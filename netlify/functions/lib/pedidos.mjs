// Pedidos: uno por clave `pedidos/AAAA-MM/NV-AAMMDD-XXXXXX` en neblua-pedidos-v31.
import { randomBytes } from 'node:crypto';
import { actualizar } from './blobs.mjs';
import { ALMACENES, contexto, ErrorValidacion } from './contexto.mjs';
import { leerAjustes } from './ajustes.mjs';
import { registrarAuditoria } from './auditoria.mjs';
import { claveStock, estadoProducto, leerCatalogos } from './catalogo.mjs';
import { normalizarCelular } from './celular.mjs';
import { consumir, devolver, liberar, reservar } from './inventario.mjs';

export const ESTADOS = ['pendiente_pago', 'pago_confirmado', 'enviado', 'entregado', 'cancelado', 'expirado'];
export const NUMERO = /^NV-(\d{2})(\d{2})(\d{2})-[A-F0-9]{6}$/;
export const MENSAJE_CONFLICTO = 'Hubo mucha demanda, intenta de nuevo.';
const MAX_POR_SABOR = 10;
const MIN_COMPRA5 = 5;

// Tabla de transiciones (§3): de → a → roles autorizados.
const TRANSICIONES = {
  pendiente_pago: {
    pago_confirmado: ['principal', 'respaldo'],
    cancelado: ['principal', 'respaldo'],
    expirado: ['sistema'],
  },
  pago_confirmado: { enviado: ['principal', 'respaldo', 'encargado'], cancelado: ['principal'] },
  enviado: { entregado: ['principal', 'respaldo', 'encargado'] },
};

// Estados a los que `rol` puede llevar un pedido desde `estado` (derivado de TRANSICIONES).
export function accionesPermitidas(estado, rol) {
  return Object.entries(TRANSICIONES[estado] || {})
    .filter(([, roles]) => roles.includes(rol) && rol !== 'sistema')
    .map(([a]) => a);
}

const limpiar = (v, max) =>
  String(v ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, max);

// Hora de Colombia (UTC-5, sin horario de verano) para el número y el mes del pedido.
const fechaBogota = (d = new Date()) => new Date(d.getTime() - 5 * 3600 * 1000).toISOString();

export function generarNumero(d = new Date()) {
  const f = fechaBogota(d);
  return `NV-${f.slice(2, 4)}${f.slice(5, 7)}${f.slice(8, 10)}-${randomBytes(3).toString('hex').toUpperCase()}`;
}

export function clavePedido(numero) {
  const m = NUMERO.exec(String(numero || ''));
  if (!m) return null;
  return `pedidos/20${m[1]}-${m[2]}/${numero}`;
}

export function validarCliente(raw = {}) {
  const c = raw && typeof raw === 'object' ? raw : {};
  const nombre = limpiar(c.nombre, 120),
    ciudad = limpiar(c.ciudad, 80),
    direccion = limpiar(c.direccion, 200),
    indicaciones = limpiar(c.indicaciones, 400);
  if (nombre.length < 3 || nombre.length > 90)
    throw new ErrorValidacion('Escribe tu nombre (entre 3 y 90 caracteres).');
  const celular = normalizarCelular(c.celular);
  if (!celular) throw new ErrorValidacion('Escribe un celular colombiano válido (10 dígitos que empiezan por 3).');
  if (ciudad.length < 2 || ciudad.length > 60) throw new ErrorValidacion('Escribe la ciudad de entrega.');
  if (direccion.length < 5 || direccion.length > 160) throw new ErrorValidacion('Escribe la dirección de entrega.');
  if (indicaciones.length > 160) throw new ErrorValidacion('Barrio / indicaciones: máximo 160 caracteres.');
  return { nombre, celular, ciudad, direccion, indicaciones };
}

// Valida los ítems contra el catálogo publicado y recalcula precios en el servidor.
export function validarItems(raw, catalogos, { maxUnidades = 30 } = {}) {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 70)
    throw new ErrorValidacion('El carrito está vacío o tiene demasiadas referencias.');
  const porSabor = new Map(),
    porReferencia5 = new Map(),
    filas = new Set();
  const items = [];
  let unidades = 0,
    total = 0;
  for (const item of raw) {
    const id = limpiar(item?.id, 48),
      sabor = limpiar(item?.flavor, 90),
      modo = item?.mode === 'bulk' ? 'bulk' : 'normal',
      cantidad = Number(item?.qty);
    if (!/^[a-z0-9_-]{1,48}$/.test(id) || !Number.isSafeInteger(cantidad) || cantidad < 1 || cantidad > MAX_POR_SABOR)
      throw new ErrorValidacion('Cantidad o referencia inválida.');
    const lista = modo === 'bulk' ? catalogos.bulk : catalogos.normal;
    const p = lista.find((x) => x?.id === id);
    if (!p || !(p.flavors || []).includes(sabor))
      throw new ErrorValidacion('Hay un producto o sabor que ya no está disponible. Actualiza el carrito.');
    if (estadoProducto(p) !== 'publicado')
      throw new ErrorValidacion(`${p.brand} ${p.model} está agotado. Quítalo del carrito para continuar.`);
    const precio = Number(p.price);
    if (!Number.isSafeInteger(precio) || precio <= 0 || precio > 10000000)
      throw new ErrorValidacion('Precio inválido.');
    const fila = JSON.stringify([modo, id, sabor]);
    if (filas.has(fila)) throw new ErrorValidacion('Hay sabores repetidos en el carrito.');
    filas.add(fila);
    const key = claveStock(id, sabor);
    porSabor.set(key, (porSabor.get(key) || 0) + cantidad);
    if (porSabor.get(key) > MAX_POR_SABOR)
      throw new ErrorValidacion(`Máximo ${MAX_POR_SABOR} unidades por sabor, sumando las dos modalidades (${sabor}).`);
    if (modo === 'bulk') porReferencia5.set(id, (porReferencia5.get(id) || 0) + cantidad);
    unidades += cantidad;
    total += cantidad * precio;
    items.push({
      id,
      key,
      marca: limpiar(p.brand, 80),
      modelo: limpiar(p.model, 100),
      sabor,
      modo,
      cantidad,
      precio,
      subtotal: cantidad * precio,
      costo: Number(p.cost) || 0,
    });
  }
  for (const [id, n] of porReferencia5)
    if (n < MIN_COMPRA5) {
      const p = catalogos.bulk.find((x) => x.id === id);
      throw new ErrorValidacion(`Compra 5+ requiere mínimo ${MIN_COMPRA5} unidades de ${p.brand} ${p.model}.`);
    }
  if (unidades > maxUnidades)
    throw new ErrorValidacion(`El pedido supera el máximo de ${maxUnidades} unidades. Divide tu compra o escríbenos.`);
  return { items, unidades, total };
}

const nombreSabor = (key) => {
  try {
    return JSON.parse(key)[1];
  } catch {
    return key;
  }
};

// Valida, reserva y escribe el pedido (onlyIfNew). Si la escritura falla, libera la reserva.
// Devuelve { pedido } o { error, status, ... }. Lanza ErrorValidacion con datos inválidos.
export async function crearPedido(datos, ctx = contexto()) {
  if (datos?.adult !== true || datos?.privacyConsent !== true)
    throw new ErrorValidacion('Debes confirmar que eres mayor de edad y aceptar el tratamiento de datos.');
  const cliente = validarCliente(datos.customer);
  const [ajustes, catalogos] = await Promise.all([leerAjustes(ctx), leerCatalogos(ctx)]);
  const { items, unidades, total } = validarItems(datos.items, catalogos, {
    maxUnidades: ajustes.maxUnidadesPorPedido,
  });
  const ahora = new Date();
  const creadoEn = ahora.toISOString();
  const expiraEn = new Date(ahora.getTime() + ajustes.horasExpiracion * 3600 * 1000).toISOString();
  const numero = generarNumero(ahora);

  const r = await reservar(numero, items, expiraEn, ctx);
  if (r.conflicto) {
    await registrarAuditoria('conflicto', `Reserva de ${numero} agotó los reintentos`, 'sistema', ctx);
    return { error: MENSAJE_CONFLICTO, status: 409 };
  }
  if (r.error === 'sin_stock') {
    const nombres = r.faltantes.map(nombreSabor);
    return {
      error: `No hay unidades suficientes de: ${nombres.join(', ')}. Actualiza el carrito.`,
      status: 409,
      sinStock: r.faltantes.map((k) => {
        const [id, sabor] = JSON.parse(k);
        return { id, sabor };
      }),
    };
  }
  if (r.error) return { error: MENSAJE_CONFLICTO, status: 409 };

  const pedido = {
    numero,
    creadoEn,
    actualizadoEn: creadoEn,
    expiraEn,
    estado: 'pendiente_pago',
    cliente,
    items: items.map(({ key, ...i }) => i),
    total,
    unidades,
    stock: 'reservado',
    pago: { metodo: null, confirmadoPor: null, confirmadoEn: null },
    envio: { transportadora: '', guia: '', enviadoEn: null, entregadoEn: null },
    historial: [{ en: creadoEn, por: 'cliente', de: null, a: 'pendiente_pago', nota: '' }],
    consentimientos: { mayorDeEdadEn: creadoEn, privacidadEn: creadoEn },
    migradoDesde: null,
  };
  let escrito = null;
  try {
    escrito = await ctx.store(ALMACENES.pedidos).setJSON(clavePedido(numero), pedido, { onlyIfNew: true });
  } catch (e) {
    console.error('crearPedido', e);
  }
  if (!escrito?.modified) {
    await liberar(numero, 'fallo al guardar el pedido', ctx);
    await registrarAuditoria('alerta', `No se pudo guardar ${numero}; reserva liberada`, 'sistema', ctx);
    return { error: MENSAJE_CONFLICTO, status: 409 };
  }
  return { pedido };
}

export async function obtenerPedido(numero, ctx = contexto()) {
  const key = clavePedido(numero);
  if (!key) return null;
  return ctx.store(ALMACENES.pedidos).get(key, { type: 'json', consistency: 'strong' });
}

export async function listarPedidosMes(mes, ctx = contexto()) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes || '')) return [];
  const store = ctx.store(ALMACENES.pedidos);
  const { blobs = [] } = await store.list({ prefix: `pedidos/${mes}/` });
  const pedidos = await Promise.all(blobs.map((b) => store.get(b.key, { type: 'json', consistency: 'strong' })));
  return pedidos.filter(Boolean).sort((a, b) => String(b.creadoEn).localeCompare(String(a.creadoEn)));
}

function revisarDatos(a, datos) {
  if (a === 'pago_confirmado') {
    const metodo = datos?.metodo;
    if (!['nequi', 'breb'].includes(metodo)) throw new ErrorValidacion('Indica el método de pago: Nequi o Bre-B.');
    return { metodo };
  }
  if (a === 'enviado') {
    const transportadora = limpiar(datos?.transportadora, 100),
      guia = limpiar(datos?.guia, 110);
    if (!transportadora || !guia) throw new ErrorValidacion('Indica la transportadora y el número de guía.');
    return { transportadora, guia };
  }
  return {};
}

// Cambia el estado según la tabla del §3. Primero escribe el pedido (onlyIfMatch) con la marca
// de stock y después ajusta el inventario: ante una caída el error queda del lado seguro y la
// expiración completa la operación pendiente (ver expiracion.mjs).
export async function transicionar(numero, a, actor, rol, datos = {}, ctx = contexto()) {
  const key = clavePedido(numero);
  if (!key) return { error: 'Número de pedido inválido.', status: 400 };
  if (!ESTADOS.includes(a)) return { error: 'Estado inválido.', status: 400 };
  const extra = revisarDatos(a, datos);
  const nota = limpiar(datos?.nota, 300);
  let de = null;
  const r = await actualizar(
    ctx.store(ALMACENES.pedidos),
    key,
    (p, { existe }) => {
      if (!existe) return { error: 'Pedido no encontrado.', status: 404 };
      de = p.estado;
      const roles = TRANSICIONES[p.estado]?.[a];
      if (!roles) return { error: `No se puede pasar de ${p.estado} a ${a}.`, status: 409 };
      if (!roles.includes(rol)) return { error: 'No tienes permisos para este cambio de estado.', status: 403 };
      const en = new Date().toISOString();
      if (a === 'pago_confirmado') {
        p.pago = { metodo: extra.metodo, confirmadoPor: actor, confirmadoEn: en };
        if (p.stock === 'reservado') p.stock = 'consumido';
      }
      if (a === 'cancelado' || a === 'expirado') {
        if (p.stock === 'reservado') p.stock = 'liberado';
        else if (p.stock === 'consumido') p.stock = 'devuelto';
      }
      if (a === 'enviado') p.envio = { ...(p.envio || {}), ...extra, enviadoEn: en };
      if (a === 'entregado') p.envio = { ...(p.envio || {}), entregadoEn: en };
      p.estado = a;
      p.actualizadoEn = en;
      p.historial = [...(p.historial || []), { en, por: actor, de, a, nota }];
      return { pedido: p };
    },
    { inicial: () => null, esperar: ctx.esperar },
  );
  if (r.conflicto) {
    await registrarAuditoria('conflicto', `Cambio de ${numero} a ${a} agotó los reintentos`, actor, ctx);
    return { error: MENSAJE_CONFLICTO, status: 409 };
  }
  if (r.error) return r;
  const p = r.pedido;
  let s = null;
  if (a === 'pago_confirmado') s = await consumir(numero, ctx);
  else if (de === 'pendiente_pago' && (a === 'cancelado' || a === 'expirado')) s = await liberar(numero, a, ctx);
  else if (de === 'pago_confirmado' && a === 'cancelado' && p.stock === 'devuelto')
    s = await devolver(
      numero,
      p.items.map((i) => ({ key: claveStock(i.id, i.sabor), cantidad: i.cantidad })),
      a,
      ctx,
    );
  if (s?.conflicto || s?.error)
    await registrarAuditoria(
      'alerta',
      `${numero}: estado ${a} guardado pero el inventario no se actualizó`,
      actor,
      ctx,
    );
  await registrarAuditoria(
    'pedido',
    `${numero}: ${de} → ${a}${extra.metodo ? ' (' + extra.metodo + ')' : ''}`,
    actor,
    ctx,
  );
  return { pedido: p };
}

// Lo que ve cada rol. `encargado` nunca recibe precios, totales, costos ni datos de pago
// (tampoco la referencia al comprobante histórico de V25).
export function vistaPedido(p, rol) {
  if (!p) return null;
  if (rol === 'principal') return p;
  if (rol === 'encargado') {
    const { total, pago, comprobanteV25, ...resto } = p;
    return { ...resto, items: (p.items || []).map(({ precio, subtotal, costo, ...i }) => i) };
  }
  return { ...p, items: (p.items || []).map(({ costo, ...i }) => i) };
}

export const ESTADOS_ENCARGADO = ['pago_confirmado', 'enviado', 'entregado'];
