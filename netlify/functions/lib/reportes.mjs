// Reporte mensual del panel sobre los pedidos v31 (función pura). Gastos desde neblua-finance-v30.
// Costos, utilidad y margen solo para el rol principal.
import { ESTADOS } from './pedidos.mjs';

const VENDIDOS = ['pago_confirmado', 'enviado', 'entregado'];
const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

export function calcularReporte(pedidos, gastos, mes, rol) {
  const lista = Array.isArray(pedidos) ? pedidos : [];
  const vendidos = lista.filter((p) => VENDIDOS.includes(p.estado));
  const pendientes = lista.filter((p) => p.estado === 'pendiente_pago');
  const suma = (arr) => arr.reduce((s, p) => s + n(p.total), 0);
  const porMetodo = (m) => vendidos.filter((p) => p.pago?.metodo === m);
  const nequi = porMetodo('nequi'),
    breb = porMetodo('breb');

  const productos = new Map();
  let costos = 0;
  for (const p of vendidos)
    for (const i of p.items || []) {
      const clave = JSON.stringify([i.marca, i.modelo, i.sabor, i.modo]);
      const fila = productos.get(clave) || {
        marca: i.marca,
        modelo: i.modelo,
        sabor: i.sabor,
        modo: i.modo,
        unidades: 0,
        total: 0,
      };
      fila.unidades += n(i.cantidad);
      fila.total += n(i.subtotal);
      productos.set(clave, fila);
      costos += n(i.cantidad) * n(i.costo);
    }

  const ventasTotal = suma(vendidos);
  const totalGastos = (Array.isArray(gastos) ? gastos : [])
    .filter((g) => String(g?.date || '').slice(0, 7) === mes)
    .reduce((s, g) => s + n(g.amount), 0);

  const reporte = {
    month: mes,
    pedidos: lista.length,
    porEstado: Object.fromEntries(ESTADOS.map((e) => [e, lista.filter((p) => p.estado === e).length])),
    ventas: {
      total: ventasTotal,
      nequi: suma(nequi),
      breb: suma(breb),
      pedidosNequi: nequi.length,
      pedidosBreb: breb.length,
    },
    pendientes: { pedidos: pendientes.length, total: suma(pendientes) },
    gastos: totalGastos,
    productos: [...productos.values()].sort((a, b) => b.unidades - a.unidades || b.total - a.total),
  };
  if (rol === 'principal') {
    reporte.costos = costos;
    reporte.utilidad = ventasTotal - costos - totalGastos;
    reporte.margen = ventasTotal ? Math.round((reporte.utilidad / ventasTotal) * 10000) / 100 : 0;
  }
  return reporte;
}
