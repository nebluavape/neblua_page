// Siembra stock de prueba (20 unidades por sabor) en los Blobs LOCALES de `netlify dev`.
// Uso: npm run semilla [-- --url http://localhost:8888]
// Seguridad: solo escribe si el destino es local (validarDestino) y el servidor responde como `netlify dev`.
// Las escrituras van únicamente por la API de `ops` (que usa lib/blobs.mjs). La contraseña nunca se imprime.
import { existsSync, readFileSync } from 'node:fs';
import console from 'node:console';
import process from 'node:process';
import { fileURLToPath, pathToFileURL, URL } from 'node:url';

const { fetch } = globalThis;
const CANTIDAD = 20;
const HOSTS_LOCALES = ['localhost', '127.0.0.1', '[::1]'];
const VARIABLES_PROHIBIDAS = ['E2E_BASE_URL', 'NETLIFY_SITE_ID', 'NETLIFY_AUTH_TOKEN', 'CONTEXT'];

// Pura: decide si es seguro escribir. Devuelve { ok, motivo }.
export function validarDestino({ url, env = {}, estadoNetlify = null } = {}) {
  let u;
  try {
    u = new URL(String(url));
  } catch {
    return { ok: false, motivo: 'La URL no es válida.' };
  }
  if (u.protocol !== 'http:') return { ok: false, motivo: 'Solo se admite http (servidor local).' };
  if (!HOSTS_LOCALES.includes(u.hostname)) return { ok: false, motivo: `El host ${u.hostname} no es local.` };
  for (const v of VARIABLES_PROHIBIDAS) {
    if (env[v]) return { ok: false, motivo: `La variable ${v} indica un entorno de Netlify o remoto.` };
  }
  if (env.NETLIFY === 'true') return { ok: false, motivo: 'Se detectó un build de Netlify (NETLIFY=true).' };
  if (estadoNetlify?.siteId) return { ok: false, motivo: 'El repositorio está vinculado a un sitio de Netlify.' };
  return { ok: true, motivo: '' };
}

function leerJson(ruta) {
  try {
    return existsSync(ruta) ? JSON.parse(readFileSync(ruta, 'utf8')) : null;
  } catch {
    return null;
  }
}

function leerEnvLocal() {
  const salida = {};
  try {
    const ruta = fileURLToPath(new URL('../.env', import.meta.url));
    for (const linea of readFileSync(ruta, 'utf8').split(/\r?\n/)) {
      const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(linea);
      if (m) salida[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
    }
  } catch {}
  return salida;
}

function fallar(mensaje) {
  console.error('Semilla: ' + mensaje);
  process.exit(1);
}

async function principal() {
  const args = process.argv.slice(2);
  const i = args.indexOf('--url');
  const url = (i >= 0 ? args[i + 1] || '' : 'http://localhost:8888').replace(/\/+$/, '');
  const estadoNetlify = leerJson(fileURLToPath(new URL('../.netlify/state.json', import.meta.url)));
  const destino = validarDestino({ url, env: process.env, estadoNetlify });
  if (!destino.ok) fallar('destino rechazado, no se escribió nada. ' + destino.motivo);

  const clave = process.env.NEBLUA_ADMIN_PASSWORD || leerEnvLocal().NEBLUA_ADMIN_PASSWORD || '';
  if (!clave) fallar('falta NEBLUA_ADMIN_PASSWORD (entorno o .env local).');

  const SERVIDOR_APAGADO = 'no hay servidor en ' + url + '. Arranca primero npm run dev.';
  // Un `netlify dev` local responde con `x-powered-by: Express` (lo pone el proxy de netlify-cli) y NO trae
  // cabeceras de borde de Netlify (`cache-status`, `age`) ni de CDN (`via`, `cf-ray`). Aunque la URL diga
  // localhost, un túnel o proxy hacia un sitio publicado no cumpliría esto y no se escribiría nada.
  // (`x-nf-request-id` y `server: Netlify` también salen en local, por eso no sirven para distinguir.)
  let sonda;
  try {
    sonda = await fetch(url + '/.netlify/functions/site-config');
  } catch {
    fallar(SERVIDOR_APAGADO);
  }
  if (!sonda.ok) fallar(`site-config respondió ${sonda.status}; ¿está corriendo netlify dev?`);
  const h = sonda.headers;
  const pareceLocal = /express/i.test(h.get('x-powered-by') || '');
  const pareceCDN = ['cache-status', 'age', 'via', 'cf-ray'].some((n) => h.has(n));
  if (!pareceLocal || pareceCDN) fallar('el servidor no parece un netlify dev local. No se escribió nada.');

  const cabeceras = { 'Content-Type': 'application/json', Origin: url };
  let login;
  try {
    login = await fetch(url + '/.netlify/functions/auth?action=login', {
      method: 'POST',
      headers: cabeceras,
      body: JSON.stringify({ username: 'principal', password: clave }),
    });
  } catch {
    fallar(SERVIDOR_APAGADO);
  }
  if (login.status !== 200) fallar(`el login falló (${login.status}). Revisa NEBLUA_ADMIN_PASSWORD.`);
  const galleta = /neblua_session_v30=[^;]+/.exec(login.headers.get('set-cookie') || '')?.[0];
  if (!galleta) fallar('el login no devolvió cookie de sesión.');
  cabeceras.Cookie = galleta;

  const cat = await fetch(url + '/.netlify/functions/ops?view=catalog', { headers: cabeceras });
  if (!cat.ok) fallar(`no se pudo leer el catálogo (${cat.status}).`);
  const { catalog = [], cards = [] } = await cat.json();
  const filas = [];
  const vistos = new Set();
  let referencias = 0;
  for (const p of [...catalog, ...cards]) {
    if (!p?.id || !Array.isArray(p.flavors) || !p.flavors.length) continue;
    referencias++;
    for (const sabor of p.flavors) {
      // El stock se identifica por [id, sabor]: una pareja repetida (misma referencia en ambos catálogos) va una vez.
      const clave = JSON.stringify([p.id, sabor]);
      if (vistos.has(clave)) continue;
      vistos.add(clave);
      filas.push({ id: p.id, sabor, cantidad: CANTIDAD });
    }
  }
  if (!filas.length) fallar('el catálogo no tiene sabores.');

  // Lotes pequeños por si hay un tope de filas por carga; cada lote es todo o nada y absoluto (idempotente).
  const LOTE = 100;
  for (let k = 0; k < filas.length; k += LOTE) {
    const r = await fetch(url + '/.netlify/functions/ops', {
      method: 'POST',
      headers: cabeceras,
      body: JSON.stringify({ action: 'stockBulk', modo: 'ajuste', filas: filas.slice(k, k + LOTE) }),
    });
    if (!r.ok) {
      const cuerpo = await r.json().catch(() => ({}));
      const detalle = (cuerpo.errores || [])
        .slice(0, 3)
        .map((e) => e.error)
        .join(' ');
      fallar(`la carga de stock falló (${r.status}): ${String(cuerpo.error || '').slice(0, 200)} ${detalle}`);
    }
  }
  console.log(`Semilla lista: ${referencias} referencias, ${filas.length} sabores con ${CANTIDAD} unidades cada uno.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  principal().catch(() => fallar('error inesperado. ¿Está corriendo npm run dev?'));
}
