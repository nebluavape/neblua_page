// Ayudantes de los E2E: credenciales, sesiones por API, siembra de datos y llamadas al servidor.
// Las contraseñas salen de process.env o del .env local y nunca se imprimen ni se escriben.
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { URL, URLSearchParams, fileURLToPath } from 'node:url';
import { expect, request } from '@playwright/test';
import { slugProducto } from '../../js/comun/formato.js';

// Por defecto, el `netlify dev` local. Con E2E_BASE_URL (p. ej. la URL https del sitio de staging)
// la suite corre contra ese sitio y no arranca ningún servidor.
export const BASE = (process.env.E2E_BASE_URL || 'http://localhost:8888').replace(/\/+$/, '');
export const REMOTO = Boolean(process.env.E2E_BASE_URL);
// Token de Turnstile para los pedidos creados por API: en local se omite; en staging, el token de
// prueba de Cloudflare que su llave secreta de prueba siempre aprueba.
const TOKEN_TURNSTILE = process.env.E2E_TURNSTILE_TOKEN || '';
export const OPS = '/.netlify/functions/ops';
export const ORDERS = '/.netlify/functions/orders';
const AUTH = '/.netlify/functions/auth';
const COOKIE = 'neblua_session_v30';

// Datos ficticios del comprador (nunca datos reales).
export const CLIENTE = Object.freeze({
  nombre: 'Prueba E2E Ficticia',
  celularVisible: '300 123 4567',
  celular: '3001234567',
  ciudad: 'Guacarí',
  direccion: 'Calle Falsa 123 casa 4',
  indicaciones: 'Barrio de prueba',
});
export const WHATSAPP_PRUEBA = '3000000000';

const VARIABLES = {
  principal: 'NEBLUA_ADMIN_PASSWORD',
  respaldo: 'NEBLUA_BACKUP_PASSWORD',
  encargado: 'NEBLUA_STAFF_PASSWORD',
};

let archivoEnv = null;
function leerEnvLocal() {
  if (archivoEnv) return archivoEnv;
  archivoEnv = {};
  try {
    // En remoto solo se lee el archivo indicado en E2E_ENV_FILE: las claves del .env local no son las de staging.
    if (REMOTO && !process.env.E2E_ENV_FILE) return archivoEnv;
    const ruta = process.env.E2E_ENV_FILE || fileURLToPath(new URL('../../.env', import.meta.url));
    for (const linea of readFileSync(ruta, 'utf8').split(/\r?\n/)) {
      const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(linea);
      if (m) archivoEnv[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
    }
  } catch {}
  return archivoEnv;
}

// Contraseña del rol o '' si no está configurada (≥ 14 caracteres, como exige el servidor).
export function clave(rol) {
  const nombre = VARIABLES[rol];
  const v = process.env[nombre] || leerEnvLocal()[nombre] || '';
  return v.length >= 14 ? v : '';
}
export const motivoSinClave = (rol) => `Falta ${VARIABLES[rol]} (process.env, E2E_ENV_FILE o .env local).`;

// Inicia sesión por API y devuelve el valor de la cookie de sesión.
export async function cookieDe(rol) {
  const ctx = await request.newContext({ baseURL: BASE, extraHTTPHeaders: { Origin: BASE } });
  try {
    const r = await ctx.post(AUTH + '?action=login', { data: { username: rol, password: clave(rol) } });
    expect(r.status(), 'login por API de ' + rol).toBe(200);
    const encabezado = r.headersArray().find((x) => x.name.toLowerCase() === 'set-cookie')?.value || '';
    const m = new RegExp(COOKIE + '=([^;]+)').exec(encabezado);
    expect(m, 'cookie de sesión').toBeTruthy();
    return m[1];
  } finally {
    await ctx.dispose();
  }
}

// Contexto de API autenticado como el rol (cookie y Origin en cada llamada).
export async function apiDe(rol) {
  const valor = await cookieDe(rol);
  const api = await request.newContext({
    baseURL: BASE,
    extraHTTPHeaders: { Origin: BASE, Cookie: `${COOKIE}=${valor}` },
  });
  api.cookieSesion = valor;
  return api;
}

// Pone la cookie de sesión del rol en el contexto del navegador.
export async function sesionEnNavegador(context, rol) {
  const valor = await cookieDe(rol);
  await context.addCookies([
    { name: COOKIE, value: valor, url: BASE, httpOnly: true, secure: BASE.startsWith('https:'), sameSite: 'Strict' },
  ]);
}

export async function apiPublica() {
  return request.newContext({ baseURL: BASE, extraHTTPHeaders: { Origin: BASE } });
}

async function json(r, esperado = 200) {
  const cuerpo = await r.json().catch(() => ({}));
  expect(r.status(), `${r.url()} → ${JSON.stringify(cuerpo).slice(0, 300)}`).toBe(esperado);
  return cuerpo;
}

export const ver = async (api, view, params = {}, esperado = 200) =>
  json(await api.get(OPS + '?' + new URLSearchParams({ view, ...params })), esperado);
export const accion = async (api, action, datos = {}, esperado = 200) =>
  json(await api.post(OPS, { data: { action, ...datos } }), esperado);

export const claveStock = (id, sabor) => JSON.stringify([id, sabor]);

// Stock público disponible de [id, sabor].
export async function stockPublico(id, sabor) {
  const api = await apiPublica();
  try {
    const d = await json(await api.get(ORDERS + '?view=public'));
    return d.inventory[claveStock(id, sabor)];
  } finally {
    await api.dispose();
  }
}

// Elige productos reales del catálogo publicado (sin inventar ids): un sabor del catálogo normal y uno
// de Compra 5+ de otra referencia (el stock se comparte por [id, sabor]).
export async function elegirProductos() {
  const api = await apiPublica();
  try {
    const cfg = await json(await api.get('/.netlify/functions/site-config'));
    const normales = cfg.catalog.filter((p) => p.status === 'publicado' && p.flavors.length >= 2);
    const normal = normales[0];
    const bulk = cfg.cards.find((p) => p.status === 'publicado' && p.id !== normal.id && p.flavors.length);
    expect(normal, 'producto publicado del catálogo normal').toBeTruthy();
    expect(bulk, 'producto publicado de Compra 5+').toBeTruthy();
    const pieza = (p, sabor) => ({
      id: p.id,
      slug: slugProducto(p.brand, p.model),
      marca: p.brand,
      modelo: p.model,
      puffs: p.puffs,
      precio: p.price,
      sabor,
    });
    return {
      normal: pieza(normal, normal.flavors[0]),
      normal2: pieza(normal, normal.flavors[1]),
      bulk: pieza(bulk, bulk.flavors[0]),
    };
  } finally {
    await api.dispose();
  }
}

// Fija el stock de los productos elegidos (stockBulk modo ajuste) y deja un WhatsApp de prueba si no hay.
export async function sembrar(principal, productos, cantidad = 20) {
  const filas = Object.values(productos).map((p) => ({ id: p.id, sabor: p.sabor, cantidad }));
  const r = await accion(principal, 'stockBulk', { modo: 'ajuste', filas });
  expect(r.aplicadas).toBe(filas.length);
  const { settings } = await ver(principal, 'settings');
  if (!settings.whatsapp) await accion(principal, 'settings', { settings: { whatsapp: WHATSAPP_PRUEBA } });
  return (await ver(principal, 'settings')).settings;
}

// Crea un pedido por la API pública, como lo hace la tienda.
export async function crearPedido(items) {
  const api = await apiPublica();
  try {
    const r = await api.post(ORDERS, {
      data: {
        action: 'create',
        customer: {
          nombre: CLIENTE.nombre,
          celular: CLIENTE.celular,
          ciudad: CLIENTE.ciudad,
          direccion: CLIENTE.direccion,
          indicaciones: CLIENTE.indicaciones,
        },
        items: items.map((i) => ({ id: i.id, flavor: i.sabor, qty: i.qty, mode: i.mode || 'normal' })),
        adult: true,
        privacyConsent: true,
        website: '',
        turnstileToken: TOKEN_TURNSTILE,
      },
    });
    return (await json(r, 201)).order;
  } finally {
    await api.dispose();
  }
}

// Cancela un pedido si sigue pendiente (limpieza para no dejar reservas colgadas).
export async function cancelarSiPendiente(principal, numero) {
  if (!numero) return;
  const d = await ver(principal, 'order', { numero });
  if (d.order.estado === 'pendiente_pago')
    await accion(principal, 'cancel', { numero, datos: { nota: 'Limpieza E2E' } });
}

// Páginas de la tienda (Fase 2: multipágina). El producto usa el slug de un producto real del catálogo.
export const PAGINAS = [
  '/',
  '/catalogo',
  '/mayoristas',
  '/pedido',
  '/privacidad',
  '/informacion-producto',
  '/condiciones',
  '/no-existe',
];
export const prueba = (page, nombre) => page.locator(`[data-prueba="${nombre}"]`);

// Entra a la tienda y acepta la verificación de edad (se recuerda en el navegador para las demás páginas).
export async function entrarTienda(page) {
  await page.goto('/');
  const puerta = page.getByRole('dialog', { name: 'SOLO PARA MAYORES DE 18 AÑOS' });
  await expect(puerta).toBeVisible();
  await page.getByRole('button', { name: 'Soy mayor de 18' }).click();
  await expect(puerta).toBeHidden();
}

// Inicia sesión por la interfaz del panel.
export async function loginPanel(page, rol) {
  await page.goto('/admin.html');
  await page.getByLabel('Usuario').fill(rol);
  await page.getByLabel('Contraseña privada').fill(clave(rol));
  await page.getByRole('button', { name: 'Entrar al panel' }).click();
  await expect(page.locator('#who')).toContainText(new RegExp(rol, 'i'));
}

// Sin scroll horizontal en la página.
export async function sinScrollHorizontal(page) {
  // Se evalúa como texto en el navegador (este archivo corre en Node).
  return page.evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth');
}

// Página de producto (TASK-007): elige el sabor por su chip (exacto, por data-sabor) y agrega la cantidad indicada.
export async function agregarDesdeProducto(page, sabor) {
  const chip = prueba(page, 'selector-sabor').locator(`.chip[data-sabor="${sabor.replace(/"/g, '\\"')}"]`);
  await chip.click();
  await expect(chip).toHaveAttribute('aria-pressed', 'true');
  await expect(prueba(page, 'limite-sabor')).toContainText('Máximo 10 por sabor');
  await prueba(page, 'agregar').click();
}
