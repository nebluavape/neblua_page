// API pública de pedidos: inventario disponible y creación de pedidos (flujo C, ADR-002).
// Sin seguimiento ni comprobantes (ADR-005 y §6 regla 2).
import { createHash } from 'node:crypto';
import { actualizar } from './lib/blobs.mjs';
import { contexto, ErrorValidacion } from './lib/contexto.mjs';
import { leerAjustes } from './lib/ajustes.mjs';
import { clavesVisibles, leerCatalogos } from './lib/catalogo.mjs';
import { leerInventario } from './lib/inventario.mjs';
import { crearPedido } from './lib/pedidos.mjs';

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};
const response = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
const sha = (v) => createHash('sha256').update(String(v)).digest('hex');
function sameOrigin(req) {
  const origin = req.headers.get('origin');
  return !!origin && origin === new URL(req.url).origin;
}
// Pedidos por hora por IP: NEBLUA_PEDIDOS_POR_HORA (entero de 1 a 1000); si falta o es inválida, 8.
export function limitePedidosPorHora(env = process.env) {
  const v = String(env?.NEBLUA_PEDIDOS_POR_HORA ?? '').trim();
  const n = /^\d+$/.test(v) ? Number(v) : NaN;
  return Number.isSafeInteger(n) && n >= 1 && n <= 1000 ? n : 8;
}
// Límite por IP y hora. Ante conflictos agotados se rechaza (falla cerrado).
async function antiSpam(req, ctx) {
  const limite = limitePedidosPorHora(ctx.env);
  const ip =
    req.headers.get('x-nf-client-connection-ip') || req.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown';
  const key = sha(ip + ':' + new Date().toISOString().slice(0, 13));
  const r = await actualizar(
    ctx.store('neblua-order-rate-v25'),
    key,
    (v) => {
      const count = Number(v.count) || 0;
      if (count >= limite) return { error: 'limite' };
      v.count = count + 1;
      return {};
    },
    { esperar: ctx.esperar },
  );
  return r.ok === true;
}
// Turnstile es obligatorio: sin secret solo se omite en `netlify dev` (NETLIFY_DEV exactamente 'true').
export function captchaMode(env = process.env) {
  if (env.NEBLUA_TURNSTILE_SECRET) return 'verify';
  return env.NETLIFY_DEV === 'true' ? 'skip' : 'disabled';
}
async function verifyTurnstile(token, secret) {
  if (!token) return false;
  try {
    const body = new URLSearchParams({ secret, response: token });
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(6000),
    });
    const data = await res.json();
    return data.success === true;
  } catch {
    return false;
  }
}

// { inventory: { '["id","sabor"]': disponibles }, whatsapp, turnstileSiteKey }. No lee pedidos.
export async function vistaPublica(ctx = contexto()) {
  const [catalogos, inv, ajustes] = await Promise.all([leerCatalogos(ctx), leerInventario(ctx), leerAjustes(ctx)]);
  const inventory = {};
  for (const key of clavesVisibles(catalogos)) {
    const n = inv.stock[key];
    inventory[key] = Number.isSafeInteger(n) && n > 0 ? n : 0;
  }
  return { inventory, whatsapp: ajustes.whatsapp || '', turnstileSiteKey: ctx.env?.NEBLUA_TURNSTILE_SITE_KEY || '' };
}

export default async function handler(req) {
  try {
    const url = new URL(req.url);
    if (req.method === 'GET') {
      if ((url.searchParams.get('view') || 'public') !== 'public')
        return response({ error: 'Consulta inválida.' }, 400);
      return response(await vistaPublica());
    }
    if (req.method !== 'POST') return response({ error: 'Método no permitido.' }, 405);
    if (!sameOrigin(req)) return response({ error: 'Origen no autorizado.' }, 403);
    const raw = await req.text();
    if (raw.length > 100_000) return response({ error: 'Solicitud demasiado grande.' }, 413);
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      return response({ error: 'Formato JSON inválido.' }, 400);
    }
    if (data?.action !== 'create') return response({ error: 'Acción no reconocida.' }, 400);
    if (String(data.website ?? '').trim()) return response({ error: 'Solicitud rechazada.' }, 400);
    const captcha = captchaMode();
    if (captcha === 'disabled')
      return response({ error: 'Pedidos deshabilitados: falta configurar la verificación anti-spam.' }, 503);
    if (captcha === 'verify' && !(await verifyTurnstile(data.turnstileToken, process.env.NEBLUA_TURNSTILE_SECRET)))
      return response({ error: 'Completa la verificación anti-spam.' }, 400);
    const ctx = contexto();
    if (!(await antiSpam(req, ctx))) return response({ error: 'Demasiadas solicitudes. Intenta más tarde.' }, 429);
    const r = await crearPedido(data, ctx);
    if (r.error) {
      const { status, ...cuerpo } = r;
      return response(cuerpo, status || 400);
    }
    const p = r.pedido;
    const { whatsapp } = await leerAjustes(ctx);
    return response(
      {
        order: {
          numero: p.numero,
          total: p.total,
          expiraEn: p.expiraEn,
          items: p.items.map(({ marca, modelo, sabor, modo, cantidad, subtotal }) => ({
            marca,
            modelo,
            sabor,
            modo,
            cantidad,
            subtotal,
          })),
        },
        whatsapp: whatsapp || '',
      },
      201,
    );
  } catch (e) {
    if (e instanceof ErrorValidacion) return response({ error: e.message }, 400);
    console.error('orders api', e);
    return response({ error: 'No se pudo completar la operación. Intenta nuevamente.' }, 500);
  }
}
