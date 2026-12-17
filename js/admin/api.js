// Llamadas al servidor del panel. Los errores conservan el cuerpo (p. ej. `errores` de stockBulk).
export const API = '/.netlify/functions/ops',
  AUTH = '/.netlify/functions/auth';

export async function request(url, method = 'GET', body) {
  const r = await fetch(url, {
    method,
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = Error(d.error || 'No se pudo completar la operación.');
    e.status = r.status;
    e.datos = d;
    throw e;
  }
  return d;
}

export const get = (view, params = {}) =>
  request(
    API + '?' + new URLSearchParams({ view, ...Object.fromEntries(Object.entries(params).filter(([, v]) => v)) }),
  );
export const post = (action, payload = {}) => request(API, 'POST', { action, ...payload });
