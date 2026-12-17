import { getStore } from '@netlify/blobs';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
const COOKIE = 'neblua_session_v30';
export const respond = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...extra,
    },
  });
export const clean = (v, max = 140) =>
  String(v ?? '')
    .trim()
    .slice(0, max);
const sha = (v) => createHash('sha256').update(String(v)).digest('hex');
const safe = (a, b) => timingSafeEqual(Buffer.from(sha(a), 'hex'), Buffer.from(sha(b), 'hex'));
const secret = () => process.env.NEBLUA_SESSION_SECRET || '';
function accounts() {
  const base = [
    { username: 'principal', role: 'principal', password: process.env.NEBLUA_ADMIN_PASSWORD || '' },
    { username: 'respaldo', role: 'respaldo', password: process.env.NEBLUA_BACKUP_PASSWORD || '' },
    { username: 'encargado', role: 'encargado', password: process.env.NEBLUA_STAFF_PASSWORD || '' },
  ];
  let extra = [];
  try {
    extra = JSON.parse(process.env.NEBLUA_USERS_JSON || '[]');
    if (!Array.isArray(extra)) extra = [];
  } catch {}
  const names = new Set(base.map((x) => x.username));
  for (const u of extra) {
    if (
      !u ||
      !/^[a-z0-9_-]{3,32}$/.test(u.username || '') ||
      !['principal', 'respaldo', 'encargado'].includes(u.role) ||
      String(u.password || '').length < 14 ||
      names.has(u.username)
    )
      continue;
    base.push({ username: u.username, role: u.role, password: u.password });
    names.add(u.username);
  }
  return base;
}
export function configured() {
  return secret().length >= 32 && String(process.env.NEBLUA_ADMIN_PASSWORD || '').length >= 14;
}
// Cookie: usuario.rol.expira.firma. La firma incluye sha256(contraseña), así que cambiar
// la contraseña invalida las sesiones abiertas sin guardar nada derivado de ella en la cookie.
const sign = (username, r, expiry, password) =>
  createHmac('sha256', secret())
    .update(`${username}.${r}.${expiry}.${sha(password)}`)
    .digest('hex');
export const sessionValue = (username, r, expiry, password) =>
  `${username}.${r}.${expiry}.${sign(username, r, expiry, password)}`;
export function verifySession(value, now = Date.now()) {
  if (!configured()) return null;
  const parts = String(value || '').split('.');
  if (parts.length !== 4) return null;
  const [username, r, expiry, sig] = parts;
  const u = accounts().find((x) => x.username === username && x.role === r && x.password.length >= 14);
  if (!u || !/^[0-9]{13}$/.test(expiry) || Number(expiry) < now || !/^[a-f0-9]{64}$/.test(sig)) return null;
  return safe(sig, sign(username, r, expiry, u.password)) ? { username, role: r } : null;
}
export function identity(req) {
  const c = (req.headers.get('cookie') || '')
    .split(';')
    .map((s) => s.trim())
    .find((s) => s.startsWith(COOKIE + '='));
  return c ? verifySession(c.slice(COOKIE.length + 1)) : null;
}
export const role = (req) => identity(req)?.role || null;
export const allowed = (req, roles = ['principal']) => roles.includes(role(req));
export const originOK = (req) => {
  const origin = req.headers.get('origin');
  return !!origin && origin === new URL(req.url).origin;
};
export function requireRole(req, roles) {
  if (!configured())
    return respond({ error: 'Configura NEBLUA_ADMIN_PASSWORD y NEBLUA_SESSION_SECRET en Netlify.' }, 503);
  return allowed(req, roles) ? null : respond({ error: 'No tienes permisos para esta operación.' }, 403);
}
export const rolesAvailable = () =>
  accounts()
    .filter((x) => x.password.length >= 14)
    .map(({ username, role }) => ({ username, role }));
async function guard(req, ok) {
  const ip = clean(
      req.headers.get('x-nf-client-connection-ip') || req.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown',
      120,
    ),
    key = sha('v30:' + ip),
    store = getStore('neblua-login-guard-v30');
  for (let n = 0; n < 7; n++) {
    const found = await store.getWithMetadata(key, { type: 'json', consistency: 'strong' }),
      current = found?.data || { fails: 0, until: 0 };
    if (!ok && current.until > Date.now()) return { blocked: true };
    const next = ok
      ? { fails: 0, until: 0 }
      : { fails: current.fails + 1, until: current.fails + 1 >= 7 ? Date.now() + 20 * 60 * 1000 : 0 };
    const result = await store.setJSON(key, next, found ? { onlyIfMatch: found.etag } : { onlyIfNew: true });
    if (result.modified) return { blocked: false };
  }
  return { blocked: true };
}
export default async function handler(req) {
  try {
    if (req.method === 'GET')
      return respond({
        configured: configured(),
        role: role(req),
        username: identity(req)?.username || null,
        rolesConfigured: role(req) === 'principal' ? rolesAvailable() : undefined,
      });
    if (req.method !== 'POST' || !originOK(req)) return respond({ error: 'Método u origen no autorizado.' }, 403);
    const action = new URL(req.url).searchParams.get('action');
    if (action === 'logout')
      return respond({ ok: true }, 200, {
        'Set-Cookie': `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`,
      });
    if (action !== 'login') return respond({ error: 'Acción inválida.' }, 400);
    if (!configured())
      return respond({ error: 'Falta configurar la contraseña principal y el secreto de sesión en Netlify.' }, 503);
    const data = await req.json().catch(() => ({})),
      pwd = clean(data.password, 256),
      username = clean(data.username || 'principal', 32).toLowerCase();
    const match = accounts().find((u) => u.username === username && u.password.length >= 14 && safe(pwd, u.password));
    const check = await guard(req, !!match);
    if (check.blocked) return respond({ error: 'Demasiados intentos. Espera 20 minutos.' }, 429);
    if (!match) return respond({ error: 'Usuario o contraseña incorrectos.' }, 401);
    const expiry = String(Date.now() + 8 * 3600 * 1000),
      value = sessionValue(match.username, match.role, expiry, match.password);
    return respond({ ok: true, role: match.role, username: match.username }, 200, {
      'Set-Cookie': `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=28800`,
    });
  } catch (e) {
    console.error('auth', e);
    return respond({ error: 'Error de autenticación.' }, 500);
  }
}
