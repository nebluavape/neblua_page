// Métricas del Resumen del panel (funciones puras). El servidor decide qué recibe cada rol: el navegador solo pinta.
import { calcularReporte } from './reportes.mjs';

const VENDIDOS = new Set(['pago_confirmado', 'enviado', 'entregado']);
const LIMITE_TOP = 5;
const DESFASE_COLOMBIA_MS = 5 * 3600 * 1000;
const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

// Día 'AAAA-MM-DD' en hora de Colombia (UTC−5, sin horario de verano), o '' si la fecha no es válida.
function diaColombia(fecha) {
  const t = Date.parse(fecha);
  return Number.isFinite(t) ? new Date(t - DESFASE_COLOMBIA_MS).toISOString().slice(0, 10) : '';
}

export function mesAnterior(mes) {
  const [anio, m] = mes.split('-').map(Number);
  return new Date(Date.UTC(anio, m - 2, 1)).toISOString().slice(0, 7);
}

/** Ventas por día del mes, según el día en que se creó el pedido. */
export function ventasPorDia(pedidos, mes) {
  const [anio, m] = mes.split('-').map(Number);
  const totalDias = new Date(Date.UTC(anio, m, 0)).getUTCDate();
  const dias = Array.from({ length: totalDias }, (_, i) => ({ dia: i + 1, total: 0, pedidos: 0 }));
  for (const p of pedidos) {
    if (!VENDIDOS.has(p.estado)) continue;
    const dia = diaColombia(p.creadoEn);
    if (dia.slice(0, 7) !== mes) continue;
    const fila = dias[Number(dia.slice(8)) - 1];
    fila.total += n(p.total);
    fila.pedidos += 1;
  }
  return dias;
}

/** Pedidos pendientes de pago que vencen antes de terminar hoy (hora de Colombia), el más próximo primero. */
export function porVencerHoy(pedidos, ahora = new Date()) {
  const fin = Date.parse(diaColombia(ahora.toISOString()) + 'T23:59:59.999-05:00');
  return pedidos
    .filter((p) => {
      const vence = Date.parse(p.expiraEn);
      return p.estado === 'pendiente_pago' && vence > ahora.getTime() && vence <= fin;
    })
    .map((p) => ({ numero: p.numero, total: n(p.total), expiraEn: p.expiraEn }))
    .sort((a, b) => a.expiraEn.localeCompare(b.expiraEn));
}

function top(productos, claveDe, armar) {
  const grupos = new Map();
  for (const x of productos) {
    const clave = claveDe(x);
    const fila = grupos.get(clave) || { ...armar(x), unidades: 0, total: 0 };
    fila.unidades += n(x.unidades);
    fila.total += n(x.total);
    grupos.set(clave, fila);
  }
  return [...grupos.values()].sort((a, b) => b.unidades - a.unidades || b.total - a.total).slice(0, LIMITE_TOP);
}

/**
 * Métricas según el rol. Principal: todas. Respaldo: método de pago y pedidos por vencer.
 * Encargado u otro rol: objeto vacío, porque solo despacha.
 */
export function calcularMetricas({ pedidos = [], anteriores = [], gastos = [], mes, rol, ahora = new Date() }) {
  if (rol !== 'principal' && rol !== 'respaldo') return {};
  const reporte = calcularReporte(pedidos, gastos, mes, rol);
  const base = {
    metodos: {
      nequi: reporte.ventas.nequi,
      breb: reporte.ventas.breb,
      pedidosNequi: reporte.ventas.pedidosNequi,
      pedidosBreb: reporte.ventas.pedidosBreb,
    },
    porVencer: porVencerHoy([...pedidos, ...anteriores], ahora),
  };
  if (rol !== 'principal') return base;
  const vendidos = pedidos.filter((p) => VENDIDOS.has(p.estado)).length;
  const total = reporte.ventas.total;
  const anterior = calcularReporte(anteriores, [], mesAnterior(mes), rol).ventas.total;
  return {
    ...base,
    ventas: {
      total,
      pedidos: vendidos,
      ticket: vendidos ? Math.round(total / vendidos) : 0,
      anterior,
      variacion: anterior ? Math.round(((total - anterior) / anterior) * 1000) / 10 : null,
    },
    dias: ventasPorDia(pedidos, mes),
    topReferencias: top(
      reporte.productos,
      (x) => JSON.stringify([x.marca, x.modelo]),
      (x) => ({ marca: x.marca, modelo: x.modelo }),
    ),
    topSabores: top(
      reporte.productos,
      (x) => JSON.stringify([x.marca, x.modelo, x.sabor]),
      (x) => ({ marca: x.marca, modelo: x.modelo, sabor: x.sabor }),
    ),
    rentabilidad: {
      costos: reporte.costos,
      gastos: reporte.gastos,
      utilidad: reporte.utilidad,
      margen: reporte.margen,
    },
  };
}
