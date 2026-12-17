// Migración aditiva V25 → v31. Solo manual (rol principal). Lee `neblua-orders-v25/state` y
// NUNCA lo modifica ni lo borra. Idempotente: onlyIfNew por clave y marca final `migracion/v25`.
import { actualizar } from './blobs.mjs';
import { ALMACENES, contexto } from './contexto.mjs';
import { registrarAuditoria } from './auditoria.mjs';
import { normalizarCelular } from './celular.mjs';
import { clavePedido, NUMERO } from './pedidos.mjs';

const MARCA = 'migracion/v25';
const LOTE = 25;

const MAPEO = {
  pendiente_pago: 'pendiente_pago',
  pago_en_revision: 'pendiente_pago',
  confirmado: 'pago_confirmado',
  preparando: 'pago_confirmado',
  pendiente_cambio: 'pago_confirmado',
  enviado: 'enviado',
  entregado: 'entregado',
  cancelado: 'cancelado',
};

const texto = (v, max) =>
  String(v ?? '')
    .trim()
    .slice(0, max);

export function convertirPedidoV25(o, ahora, actor) {
  const estado = MAPEO[o?.status];
  if (!estado || !NUMERO.test(o?.number || '')) return null;
  const en = o.createdAt || ahora;
  const celular = normalizarCelular(o.customer?.telefono) || texto(o.customer?.telefono, 22).replace(/\D/g, '');
  const indicaciones = [o.customer?.barrio, o.customer?.indicaciones]
    .map((x) => texto(x, 160))
    .filter(Boolean)
    .join(' · ');
  return {
    numero: o.number,
    creadoEn: en,
    actualizadoEn: ahora,
    expiraEn: null,
    estado,
    cliente: {
      nombre: texto(o.customer?.nombre, 90),
      celular,
      ciudad: texto(o.customer?.ciudad, 60),
      direccion: texto(o.customer?.direccion, 160),
      indicaciones: indicaciones.slice(0, 160),
    },
    items: (o.items || []).map((i) => ({
      id: i.id,
      marca: i.brand,
      modelo: i.model,
      sabor: i.flavor,
      modo: i.mode === 'bulk' ? 'bulk' : 'normal',
      cantidad: Number(i.qty) || 0,
      precio: Number(i.price) || 0,
      subtotal: Number(i.subtotal) || (Number(i.qty) || 0) * (Number(i.price) || 0),
      costo: Number(i.costAtSale) || 0,
    })),
    total: Number(o.amount) || 0,
    unidades: Number(o.units) || (o.items || []).reduce((n, i) => n + (Number(i.qty) || 0), 0),
    // En V25 el stock se descontaba al confirmar: los pendientes quedan sin reserva y no expiran solos.
    stock: ['pago_confirmado', 'enviado', 'entregado'].includes(estado) ? 'consumido' : 'liberado',
    pago: {
      metodo: null, // V25 no guardaba el método.
      confirmadoPor: o.paymentReviewedBy || null,
      confirmadoEn: o.paymentReviewedAt || null,
    },
    envio: {
      transportadora: texto(o.carrier, 100),
      guia: texto(o.tracking, 110),
      enviadoEn: o.dispatchedAt || null,
      entregadoEn: null,
    },
    historial: [{ en: ahora, por: actor, de: o.status, a: estado, nota: 'Migrado desde V25' }],
    consentimientos: { mayorDeEdadEn: o.adultDeclaredAt || null, privacidadEn: o.privacyConsentAt || null },
    notas: texto(o.notes, 600),
    comprobanteV25: o.proofSubmittedAt && /^[a-f0-9-]{36}$/.test(o.id || '') ? o.id : null,
    migradoDesde: 'v25',
  };
}

// Productos (de ambos catálogos) con fotos en base64 que hay que volver a subir (§11.4).
async function fotosBase64(ctx) {
  const cfg = await ctx.store(ALMACENES.siteConfig).get('site-v23', { type: 'json', consistency: 'strong' });
  const out = [];
  for (const [catalogo, lista] of [
    ['catalog', cfg?.catalog],
    ['cards', cfg?.cards],
  ])
    for (const p of Array.isArray(lista) ? lista : []) {
      const campos = ['photo', 'photoBox'].filter((c) => String(p?.[c] || '').startsWith('data:'));
      if (campos.length) out.push({ catalogo, id: p.id, marca: p.brand, modelo: p.model, campos });
    }
  return out;
}

export async function migrarV25({ dryRun = true, actor = 'principal' } = {}, ctx = contexto()) {
  const pedidosStore = ctx.store(ALMACENES.pedidos);
  const marca = await pedidosStore.get(MARCA, { type: 'json', consistency: 'strong' });
  const v25 = await ctx.store(ALMACENES.ordersV25).get('state', { type: 'json', consistency: 'strong' });
  const ahora = new Date().toISOString();
  const convertidos = [],
    omitidos = [];
  for (const o of v25?.orders || []) {
    const p = convertirPedidoV25(o, ahora, actor);
    if (p) convertidos.push(p);
    else omitidos.push({ numero: o?.number || null, estado: o?.status || null });
  }
  const porEstado = {};
  for (const p of convertidos) porEstado[p.estado] = (porEstado[p.estado] || 0) + 1;
  const inventario = Object.fromEntries(
    Object.entries(v25?.inventory || {}).filter(([, n]) => Number.isSafeInteger(n) && n >= 0),
  );
  const resumen = {
    dryRun: !!dryRun,
    yaMigrado: !!marca,
    hayDatosV25: !!v25,
    pedidos: convertidos.length,
    numeros: convertidos.map((p) => p.numero),
    porEstado,
    omitidos,
    inventario: { sabores: Object.keys(inventario).length },
    ajustes: { nequi: !!v25?.settings?.nequiKey, mensajeEnvio: !!v25?.settings?.shippingMessage },
    fotosBase64: await fotosBase64(ctx),
  };
  if (dryRun || marca || !v25) return resumen;

  // 1. Pedidos (onlyIfNew: lo ya copiado no se toca).
  let creados = 0;
  for (let i = 0; i < convertidos.length; i += LOTE) {
    const lote = convertidos.slice(i, i + LOTE);
    const r = await Promise.all(lote.map((p) => pedidosStore.setJSON(clavePedido(p.numero), p, { onlyIfNew: true })));
    creados += r.filter((x) => x?.modified).length;
  }
  // 2. Inventario: solo si aún no existe el nuevo (no pisa stock cargado en v31).
  const inv = await ctx
    .store(ALMACENES.inventario)
    .setJSON('inventario', { stock: inventario, reservas: {}, movimientos: [] }, { onlyIfNew: true });
  // 3. Ajustes: solo completa campos vacíos.
  const aj = await actualizar(
    ctx.store(ALMACENES.ajustes),
    'ajustes',
    (g) => {
      const llave = texto(v25.settings?.nequiKey, 90);
      const msg = texto(v25.settings?.shippingMessage, 220);
      let cambio = false;
      if (llave && !g.nequi?.llave) {
        g.nequi = { titular: '', ...(g.nequi || {}), llave };
        cambio = true;
      }
      if (msg && !g.mensajeEnvio) {
        g.mensajeEnvio = msg;
        cambio = true;
      }
      return cambio ? {} : { sinCambios: true };
    },
    { esperar: ctx.esperar },
  );
  const resultado = {
    ...resumen,
    creados,
    existentes: convertidos.length - creados,
    inventarioCopiado: !!inv?.modified,
    ajustesCopiados: !!aj.ok && !aj.sinCambios,
  };
  await pedidosStore.setJSON(
    MARCA,
    { en: ahora, por: actor, pedidos: convertidos.length, creados, inventarioCopiado: resultado.inventarioCopiado },
    { onlyIfNew: true },
  );
  await registrarAuditoria('migracion', `V25 → v31: ${creados} pedidos creados de ${convertidos.length}`, actor, ctx);
  return resultado;
}
