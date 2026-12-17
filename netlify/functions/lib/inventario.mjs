// Inventario en un solo blob para que reservar varios sabores sea atómico (Blobs no tiene
// transacciones entre claves). Forma:
//   { stock: { '["id","sabor"]': disponibles }, reservas: { 'NV-…': { items: [{ key, cantidad }], expiraEn } },
//     movimientos: [ últimos 500 ] }
// `stock` es lo disponible para vender: lo reservado ya está descontado. Sin clave = 0.
import { actualizar, leerConEtag } from './blobs.mjs';
import { ALMACENES, contexto, ErrorValidacion } from './contexto.mjs';
import { claveStock } from './catalogo.mjs';

const CLAVE = 'inventario';
const MAX_MOVIMIENTOS = 500;
const vacio = () => ({ stock: {}, reservas: {}, movimientos: [] });

function normalizar(s) {
  s.stock ??= {};
  s.reservas ??= {};
  s.movimientos ??= [];
  return s;
}
function movimiento(s, m) {
  s.movimientos.push({ en: new Date().toISOString(), ...m });
  if (s.movimientos.length > MAX_MOVIMIENTOS) s.movimientos = s.movimientos.slice(-MAX_MOVIMIENTOS);
}
const disponible = (s, key) => (Number.isSafeInteger(s.stock[key]) ? s.stock[key] : 0);

export function agrupar(items) {
  const m = new Map();
  for (const i of items || []) m.set(i.key, (m.get(i.key) || 0) + i.cantidad);
  return [...m].map(([key, cantidad]) => ({ key, cantidad }));
}

const operar = (ctx, fn) =>
  actualizar(ctx.store(ALMACENES.inventario), CLAVE, (s) => fn(normalizar(s)), {
    inicial: vacio,
    esperar: ctx.esperar,
  });

export async function leerInventario(ctx = contexto()) {
  return normalizar((await leerConEtag(ctx.store(ALMACENES.inventario), CLAVE)).data || vacio());
}

// Verifica todos los sabores, descuenta y crea la reserva en la MISMA escritura.
// Sin stock suficiente: { error: 'sin_stock', faltantes: [key…] } y no escribe nada.
export function reservar(numero, items, expiraEn, ctx = contexto()) {
  const grupos = agrupar(items);
  return operar(ctx, (s) => {
    if (s.reservas[numero]) return { error: 'reserva_existente', status: 409 };
    const faltantes = grupos.filter((i) => disponible(s, i.key) < i.cantidad).map((i) => i.key);
    if (faltantes.length) return { error: 'sin_stock', faltantes, status: 409 };
    for (const i of grupos) {
      s.stock[i.key] = disponible(s, i.key) - i.cantidad;
      movimiento(s, { tipo: 'reserva', key: i.key, cantidad: i.cantidad, despues: s.stock[i.key], pedido: numero });
    }
    s.reservas[numero] = { items: grupos, expiraEn };
    return { reservado: true };
  });
}

// Devuelve el stock reservado y borra la reserva. Idempotente: sin reserva no hace nada.
export function liberar(numero, motivo = '', ctx = contexto()) {
  return operar(ctx, (s) => {
    const r = s.reservas[numero];
    if (!r) return { sinCambios: true, liberado: false };
    for (const i of r.items) {
      s.stock[i.key] = disponible(s, i.key) + i.cantidad;
      movimiento(s, {
        tipo: 'liberacion',
        key: i.key,
        cantidad: i.cantidad,
        despues: s.stock[i.key],
        pedido: numero,
        nota: motivo,
      });
    }
    delete s.reservas[numero];
    return { liberado: true };
  });
}

// Pago confirmado: la reserva se convierte en venta (se borra SIN devolver stock).
export function consumir(numero, ctx = contexto()) {
  return operar(ctx, (s) => {
    const r = s.reservas[numero];
    if (!r) return { sinCambios: true, consumido: false };
    for (const i of r.items)
      movimiento(s, { tipo: 'venta', key: i.key, cantidad: i.cantidad, despues: disponible(s, i.key), pedido: numero });
    delete s.reservas[numero];
    return { consumido: true };
  });
}

// Cancelación de un pedido ya pagado: suma el stock de sus ítems. La idempotencia principal
// la da la marca `stock: 'devuelto'` del pedido (se escribe antes); aquí además se evita repetir
// si los movimientos recientes ya registran la devolución, y si aún existiera la reserva se libera
// en vez de sumar dos veces.
export function devolver(numero, items, motivo = '', ctx = contexto()) {
  const grupos = agrupar(items);
  return operar(ctx, (s) => {
    if (s.movimientos.some((m) => m.tipo === 'devolucion' && m.pedido === numero))
      return { sinCambios: true, devuelto: false };
    const r = s.reservas[numero];
    for (const i of r ? r.items : grupos) {
      s.stock[i.key] = disponible(s, i.key) + i.cantidad;
      movimiento(s, {
        tipo: 'devolucion',
        key: i.key,
        cantidad: i.cantidad,
        despues: s.stock[i.key],
        pedido: numero,
        nota: motivo,
      });
    }
    delete s.reservas[numero];
    return { devuelto: true };
  });
}

// entrada suma, salida resta (nunca por debajo de 0), ajuste fija lo disponible.
export function ajustar(key, tipo, cantidad, por, nota = '', ctx = contexto()) {
  const n = Number(cantidad);
  if (!['entrada', 'salida', 'ajuste'].includes(tipo)) throw new ErrorValidacion('Tipo de movimiento inválido.');
  if (!Number.isSafeInteger(n) || n < (tipo === 'ajuste' ? 0 : 1) || n > 100000)
    throw new ErrorValidacion('Cantidad inválida.');
  return operar(ctx, (s) => {
    const antes = disponible(s, key);
    const despues = tipo === 'ajuste' ? n : tipo === 'entrada' ? antes + n : antes - n;
    if (despues < 0) return { error: `Solo hay ${antes} unidades disponibles.`, status: 409 };
    s.stock[key] = despues;
    movimiento(s, { tipo, key, cantidad: n, antes, despues, por, nota: String(nota || '').slice(0, 200) });
    return { key, antes, despues };
  });
}

export const MAX_FILAS_CARGA = 500;
const MAX_CANTIDAD = 100000;

// Valida una carga masiva contra ambos catálogos (normal y Compra 5+) sin tocar el inventario.
// filas: [{ fila, id, sabor, cantidad }]. Devuelve { filas:[{ key, id, sabor, cantidad }], errores:[{ fila, error }] }.
// 'ajuste' admite 0 (fija lo disponible); 'entrada' exige al menos 1. Un sabor repetido es error.
export function validarCargaStock(filas, { normal, bulk }, modo) {
  const productos = [...(normal || []), ...(bulk || [])];
  const minimo = modo === 'ajuste' ? 0 : 1;
  const vistos = new Set();
  const validas = [],
    errores = [];
  for (const f of filas) {
    const id = String(f?.id ?? '').trim(),
      sabor = String(f?.sabor ?? '').trim(),
      textoCantidad = String(f?.cantidad ?? '').trim(),
      cantidad = /^-?\d+$/.test(textoCantidad) ? Number(textoCantidad) : NaN;
    const error = (mensaje) => errores.push({ fila: f?.fila, error: mensaje });
    const conId = productos.filter((p) => p?.id === id);
    if (!conId.length) error(`La referencia "${id.slice(0, 48)}" no existe.`);
    else if (!conId.some((p) => (p.flavors || []).includes(sabor)))
      error(`El sabor "${sabor.slice(0, 90)}" no existe en ${id}.`);
    else if (!Number.isSafeInteger(cantidad) || cantidad < minimo || cantidad > MAX_CANTIDAD)
      error(`Cantidad inválida: entero entre ${minimo} y ${MAX_CANTIDAD}.`);
    else {
      const key = claveStock(id, sabor);
      if (vistos.has(key)) error(`${id} / ${sabor} está repetido en la carga.`);
      else {
        vistos.add(key);
        validas.push({ key, id, sabor, cantidad });
      }
    }
  }
  return { filas: validas, errores };
}

// Aplica varias filas en UNA escritura condicional (todo o nada). tipo: 'entrada' suma, 'ajuste' fija.
// Devuelve { ok, cambios:[{ key, antes, despues }] } o { conflicto } si se agotan los reintentos.
export function ajustarVarios(filas, tipo, por, nota = '', ctx = contexto()) {
  if (!['entrada', 'ajuste'].includes(tipo)) throw new ErrorValidacion('Tipo de carga inválido.');
  if (!Array.isArray(filas) || !filas.length || filas.length > MAX_FILAS_CARGA)
    throw new ErrorValidacion(`Entre 1 y ${MAX_FILAS_CARGA} filas.`);
  for (const f of filas)
    if (!Number.isSafeInteger(f.cantidad) || f.cantidad < (tipo === 'ajuste' ? 0 : 1) || f.cantidad > MAX_CANTIDAD)
      throw new ErrorValidacion('Cantidad inválida.');
  return operar(ctx, (s) => {
    const cambios = filas.map((f) => {
      const antes = disponible(s, f.key);
      const despues = tipo === 'ajuste' ? f.cantidad : antes + f.cantidad;
      s.stock[f.key] = despues;
      movimiento(s, { tipo, key: f.key, cantidad: f.cantidad, antes, despues, por, nota: String(nota).slice(0, 200) });
      return { key: f.key, antes, despues };
    });
    return { cambios };
  });
}

export function sumarReservadas(inv) {
  let total = 0;
  for (const r of Object.values(inv.reservas || {})) for (const i of r.items || []) total += i.cantidad;
  return total;
}

export async function unidadesReservadas(ctx = contexto()) {
  return sumarReservadas(await leerInventario(ctx));
}
