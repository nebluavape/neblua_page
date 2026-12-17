// Catálogos publicados (normal y Compra 5+) desde Blobs, con los defaults si no existen.
import { DEFAULT_CATALOG, DEFAULT_BULK } from '../catalog-defaults.mjs';
import { ALMACENES, contexto } from './contexto.mjs';
import { formatoCOP } from './plantillas.mjs';

// Ficha técnica (Res. SIC 30838): solo estas claves, texto recortado a 200 caracteres. Sin campos llenos, null.
export const CAMPOS_FICHA = ['bateria', 'potencia', 'vidaUtil', 'recargable', 'accesorios'];
export function limpiarFicha(ficha) {
  if (!ficha || typeof ficha !== 'object' || Array.isArray(ficha)) return null;
  const salida = {};
  for (const k of CAMPOS_FICHA) {
    const v = typeof ficha[k] === 'string' ? ficha[k].replace(/\s+/g, ' ').trim().slice(0, 200) : '';
    if (v) salida[k] = v;
  }
  return Object.keys(salida).length ? salida : null;
}

export const claveStock = (id, sabor) => JSON.stringify([id, sabor]);

// Productos antiguos sin `status`: publicados salvo que tengan visible:false.
export const estadoProducto = (p) => p?.status || (p?.visible === false ? 'oculto' : 'publicado');

export async function leerCatalogos(ctx = contexto()) {
  const config = await ctx
    .store(ALMACENES.siteConfig)
    .get('site-v23', { type: 'json', consistency: 'strong' })
    .catch(() => null);
  return {
    normal: Array.isArray(config?.catalog) ? config.catalog : DEFAULT_CATALOG,
    bulk: Array.isArray(config?.cards) ? config.cards : DEFAULT_BULK,
  };
}

// Claves de stock de todos los sabores visibles en la tienda (publicados y agotados).
export function clavesVisibles({ normal, bulk }) {
  const claves = new Set();
  for (const p of [...normal, ...bulk])
    if (['publicado', 'agotado'].includes(estadoProducto(p)))
      for (const f of p.flavors || []) claves.add(claveStock(p.id, f));
  return [...claves];
}

// Solo lo publicado se puede pedir (un producto `agotado` se ve pero no se vende).
export function clavesPedibles({ normal, bulk }) {
  const claves = new Set();
  for (const p of [...normal, ...bulk])
    if (estadoProducto(p) === 'publicado') for (const f of p.flavors || []) claves.add(claveStock(p.id, f));
  return [...claves];
}

// Conteos de stock sobre los sabores pedibles (regla §6.1: sin registro = 0 = agotado).
// Única fuente para `configStatus` y el dashboard. `bajo` = entre 1 y `umbralBajo` unidades.
export function resumenStock(catalogos, stock = {}, umbralBajo = 3) {
  const claves = clavesPedibles(catalogos);
  const n = (k) => (Number.isSafeInteger(stock[k]) && stock[k] > 0 ? stock[k] : 0);
  const conStock = claves.filter((k) => n(k) > 0).length;
  const bajo = claves.filter((k) => n(k) > 0 && n(k) <= umbralBajo).length;
  return { sabores: claves.length, conStock, sinStock: claves.length - conStock, bajo };
}

// Líneas de auditoría al guardar un catálogo: precios cambiados (antes → después) y productos
// agregados o quitados. `nombre` es 'normal' o 'bulk'. Nunca incluye costos.
export function cambiosCatalogo(antes = [], despues = [], nombre) {
  const previos = new Map((antes || []).map((p) => [p.id, p]));
  const nuevos = new Set((despues || []).map((p) => p.id));
  const lineas = [];
  for (const p of despues || []) {
    const viejo = previos.get(p.id);
    if (!viejo) lineas.push(`producto agregado: ${nombre}/${p.id}`);
    else if (Number(viejo.price) !== Number(p.price))
      lineas.push(`precio: ${nombre}/${p.id} ${formatoCOP(viejo.price)} → ${formatoCOP(p.price)}`);
  }
  for (const p of antes || []) if (!nuevos.has(p.id)) lineas.push(`producto quitado: ${nombre}/${p.id}`);
  return lineas;
}
