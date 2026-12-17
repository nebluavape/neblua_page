// Catálogo normal y Compra 5+: una sola fuente, la configuración remota (ADR-011).
// Este módulo no contiene datos de productos: todo llega desde /.netlify/functions/site-config. Solo carga y
// normaliza los datos (sin DOM); las tarjetas las pintan js/tienda/marcas.js, tarjeta.js, paginas/producto.js y compra5.js.
import { slugProducto } from '../comun/formato.js';

export const MAX_PER_FLAVOR = 10; // Límite total por referencia y sabor, sumando catálogo y Compra 5+.
export const BULK_MIN = 5;
const SITE_CONFIG_URL = '/.netlify/functions/site-config';

// Estado del catálogo cargado. Se vacía y rellena en sitio para que los demás módulos vean los cambios.
export const catalog = []; // Catálogo normal, en orden de publicación.
export const BY_ID = {}; // Catálogo normal por id.
export const BULK_META = {}; // Compra 5+ por id (precios propios, nunca copiados del catálogo normal).
export const bulkIds = []; // Compra 5+, en orden de publicación.

const ID_RE = /^[a-z0-9_-]{1,48}$/;
const PHOTO_RES = [
  /^\/assets\/(?:catalogo|compras5|marca)\/[a-z0-9_-]{1,48}\.(?:webp|jpe?g|png)$/,
  /^\/\.netlify\/functions\/media\?key=[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
  /^data:image\/(?:webp|jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/,
];

// Devuelve la URL si coincide con un patrón permitido; si no, ''. Las JPG antiguas del catálogo se sirven en WebP.
export function safePhoto(url) {
  if (typeof url !== 'string' || !PHOTO_RES.some((re) => re.test(url))) return '';
  return /^\/assets\/catalogo\/[a-z0-9_-]+\.jpe?g$/.test(url) ? url.replace(/\.jpe?g$/, '.webp') : url;
}

const text = (v, max) =>
  String(v ?? '')
    .trim()
    .slice(0, max);

// Ficha técnica opcional: solo las claves conocidas con texto (máx. 200); sin ninguna, null.
export const CAMPOS_FICHA = ['bateria', 'potencia', 'vidaUtil', 'recargable', 'accesorios'];
export function normalizarFicha(f) {
  if (!f || typeof f !== 'object' || Array.isArray(f)) return null;
  const salida = {};
  for (const k of CAMPOS_FICHA) {
    const v = typeof f[k] === 'string' ? text(f[k], 200) : '';
    if (v) salida[k] = v;
  }
  return Object.keys(salida).length ? salida : null;
}

function normalize(c) {
  if (!c || c.visible === false || !ID_RE.test(String(c.id || ''))) return null;
  if (c.status !== 'publicado' && c.status !== 'agotado') return null;
  const brand = text(c.brand, 80),
    model = text(c.model, 100),
    price = Math.round(Number(c.price));
  const flavors = Array.isArray(c.flavors)
    ? c.flavors
        .filter((f) => typeof f === 'string' && f.trim())
        .map((f) => f.trim().slice(0, 90))
        .slice(0, 40)
    : [];
  if (!brand || !model || !flavors.length || !Number.isSafeInteger(price) || price < 1) return null;
  return {
    id: String(c.id),
    brand,
    model,
    puffs: text(c.puffs, 80),
    description: text(c.description, 600),
    ficha: normalizarFicha(c.ficha),
    price,
    flavors,
    sample: flavors.includes(c.sample) ? c.sample : flavors[0],
    photo: safePhoto(c.photo),
    photoBox: safePhoto(c.photoBox),
    accent: /^#[0-9a-fA-F]{6}$/.test(String(c.accent)) ? c.accent : '#6ad5ff',
    status: c.status,
    order: Number.isFinite(Number(c.order)) ? Number(c.order) : 0,
  };
}
function normalizeList(list) {
  const seen = new Set();
  return (Array.isArray(list) ? list : [])
    .map(normalize)
    .filter((p) => p && !seen.has(p.id) && seen.add(p.id))
    .sort((a, b) => a.order - b.order);
}

// Carga la configuración en el estado del módulo (sin tocar el DOM; se usa también en los tests).
export function loadCatalog(config) {
  catalog.splice(0, catalog.length, ...normalizeList(config?.catalog));
  for (const id of Object.keys(BY_ID)) delete BY_ID[id];
  for (const p of catalog) BY_ID[p.id] = p;
  const cards = normalizeList(config?.cards);
  bulkIds.splice(0, bulkIds.length, ...cards.map((p) => p.id));
  for (const id of Object.keys(BULK_META)) delete BULK_META[id];
  for (const p of cards) BULK_META[p.id] = p;
}

export function wholesaleMeta(c) {
  return c.mode === 'bulk' ? BULK_META[c.id] : BY_ID[c.id];
}

// Ruta de la página del producto (/producto/<slug>).
export function rutaProducto(p) {
  return '/producto/' + slugProducto(p.brand, p.model);
}

// Descarga la configuración. Devuelve true si el catálogo quedó cargado.
export async function fetchCatalog() {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const response = await fetch(SITE_CONFIG_URL, { cache: 'no-store', signal: controller.signal });
    clearTimeout(timeout);
    if (!response.ok) return false;
    const body = await response.json();
    if (!body || !Array.isArray(body.catalog)) return false;
    loadCatalog(body);
    return catalog.length + bulkIds.length > 0;
  } catch {
    return false;
  }
}
