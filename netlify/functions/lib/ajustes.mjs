// Ajustes del negocio (ADR-009). Los valores por defecto son placeholders: nunca datos reales.
import { actualizar, leerConEtag } from './blobs.mjs';
import { ALMACENES, contexto, ErrorValidacion } from './contexto.mjs';
import { registrarAuditoria } from './auditoria.mjs';

const CLAVE = 'ajustes';

// NEBLUA_WHATSAPP_DEFAULT: número internacional solo con dígitos; un celular de 10 dígitos
// recibe el 57 delante. Cualquier otra cosa se ignora.
export function whatsappDeVariable(env = process.env) {
  return normalizarWhatsapp(env.NEBLUA_WHATSAPP_DEFAULT) || '';
}
function normalizarWhatsapp(v) {
  const d = String(v ?? '').replace(/\D/g, '');
  if (/^3\d{9}$/.test(d)) return '57' + d;
  return /^\d{11,15}$/.test(d) ? d : null;
}

export const PLANTILLAS_DEFECTO = Object.freeze({
  datosPago:
    'Hola, recibimos tu pedido {numero}. Total: {total}.\n' +
    'Puedes pagar por Nequi: {nequi} o por Bre-B: {breb}. Titular: {titular}.\n' +
    'Cuando realices el pago, envíanos el comprobante por este chat.',
  despacho: 'Tu pedido {numero} fue enviado con {transportadora}. Número de guía: {guia}.',
});

// Datos del vendedor (Ley 1480): reales, los carga el principal en el panel; nunca en el repo.
export const VENDEDOR_VACIO = Object.freeze({ nombre: '', identificacion: '', direccion: '', correo: '' });

export function ajustesPorDefecto(env = process.env) {
  return {
    whatsapp: whatsappDeVariable(env),
    nequi: { llave: '', titular: '' },
    breb: { llave: '', titular: '' },
    vendedor: { ...VENDEDOR_VACIO },
    horasExpiracion: 24,
    maxUnidadesPorPedido: 30,
    umbralReservas: 50,
    mensajeEnvio: 'El envío se paga al recibir el paquete.',
    plantillas: { ...PLANTILLAS_DEFECTO },
  };
}

function combinar(guardado, env) {
  const base = ajustesPorDefecto(env);
  const g = guardado || {};
  return {
    ...base,
    ...g,
    whatsapp: g.whatsapp || base.whatsapp,
    nequi: { ...base.nequi, ...(g.nequi || {}) },
    breb: { ...base.breb, ...(g.breb || {}) },
    plantillas: { ...base.plantillas, ...(g.plantillas || {}) },
    vendedor: { ...base.vendedor, ...(g.vendedor || {}) },
  };
}

export async function leerAjustesGuardados(ctx = contexto()) {
  return (await leerConEtag(ctx.store(ALMACENES.ajustes), CLAVE)).data;
}

export async function leerAjustes(ctx = contexto()) {
  return combinar(await leerAjustesGuardados(ctx), ctx.env);
}

// 'ajustes' si hay número guardado en el panel, 'variable' si sale de NEBLUA_WHATSAPP_DEFAULT.
export function origenWhatsapp(guardado, env = process.env) {
  if (guardado?.whatsapp) return 'ajustes';
  return whatsappDeVariable(env) ? 'variable' : null;
}

const texto = (v, max, campo) => {
  const s = String(v ?? '').trim();
  if (s.length > max) throw new ErrorValidacion(`${campo}: máximo ${max} caracteres.`);
  return s;
};
const entero = (v, min, max, campo) => {
  const n = Number(v);
  if (!Number.isSafeInteger(n) || n < min || n > max) throw new ErrorValidacion(`${campo}: entre ${min} y ${max}.`);
  return n;
};

// Valida solo los campos presentes en `parcial`; ignora cualquier otro.
export function validarAjustes(parcial = {}) {
  const p = parcial && typeof parcial === 'object' ? parcial : {};
  const out = {};
  if ('whatsapp' in p) {
    const v = String(p.whatsapp ?? '').trim();
    const n = v ? normalizarWhatsapp(v) : '';
    if (n === null)
      throw new ErrorValidacion('WhatsApp: escribe un número válido, por ejemplo un celular de 10 dígitos.');
    out.whatsapp = n;
  }
  for (const metodo of ['nequi', 'breb'])
    if (p[metodo] && typeof p[metodo] === 'object') {
      out[metodo] = {};
      if ('llave' in p[metodo]) out[metodo].llave = texto(p[metodo].llave, 90, `Llave ${metodo}`);
      if ('titular' in p[metodo]) out[metodo].titular = texto(p[metodo].titular, 90, `Titular ${metodo}`);
    }
  if (p.vendedor && typeof p.vendedor === 'object') {
    const v = p.vendedor;
    out.vendedor = {};
    if ('nombre' in v) out.vendedor.nombre = texto(v.nombre, 120, 'Nombre del vendedor');
    if ('identificacion' in v) out.vendedor.identificacion = texto(v.identificacion, 30, 'NIT o cédula');
    if ('direccion' in v) out.vendedor.direccion = texto(v.direccion, 160, 'Dirección comercial');
    if ('correo' in v) {
      const c = texto(v.correo, 120, 'Correo de PQR');
      if (c && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c))
        throw new ErrorValidacion('Correo de PQR: escribe un correo válido.');
      out.vendedor.correo = c;
    }
  }
  if ('horasExpiracion' in p) out.horasExpiracion = entero(p.horasExpiracion, 1, 168, 'Horas de expiración');
  if ('maxUnidadesPorPedido' in p)
    out.maxUnidadesPorPedido = entero(p.maxUnidadesPorPedido, 5, 200, 'Máximo de unidades por pedido');
  if ('umbralReservas' in p) out.umbralReservas = entero(p.umbralReservas, 1, 10000, 'Umbral de reservas');
  if ('mensajeEnvio' in p) out.mensajeEnvio = texto(p.mensajeEnvio, 220, 'Mensaje de envío');
  if (p.plantillas && typeof p.plantillas === 'object') {
    out.plantillas = {};
    for (const k of ['datosPago', 'despacho'])
      if (k in p.plantillas) out.plantillas[k] = texto(p.plantillas[k], 1000, `Plantilla ${k}`);
  }
  return out;
}

export async function guardarAjustes(parcial, actor, ctx = contexto()) {
  const cambios = validarAjustes(parcial);
  const r = await actualizar(
    ctx.store(ALMACENES.ajustes),
    CLAVE,
    (g) => {
      for (const [k, v] of Object.entries(cambios))
        g[k] = v && typeof v === 'object' && !Array.isArray(v) ? { ...(g[k] || {}), ...v } : v;
      g.actualizadoEn = new Date().toISOString();
      g.actualizadoPor = actor;
      return {};
    },
    { esperar: ctx.esperar },
  );
  if (r.conflicto) return { error: 'Otro cambio se guardó al mismo tiempo. Intenta de nuevo.', status: 409 };
  // La auditoría registra qué campos cambiaron, nunca sus valores.
  await registrarAuditoria('ajustes', `Campos: ${Object.keys(cambios).join(', ') || 'ninguno'}`, actor, ctx);
  return { ajustes: await leerAjustes(ctx) };
}
