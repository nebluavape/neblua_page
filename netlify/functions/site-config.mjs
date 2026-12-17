import { getStore } from '@netlify/blobs';
import { DEFAULT_CATALOG, DEFAULT_BULK } from './catalog-defaults.mjs';
import { respond } from './auth.mjs';
import { leerAjustes } from './lib/ajustes.mjs';

const PUBLIC_STATUSES = ['publicado', 'agotado'];

// Productos antiguos sin `status`: publicados salvo que tengan visible:false.
const statusOf = (p) => p.status || (p.visible === false ? 'oculto' : 'publicado');

// Lista blanca de campos públicos: nunca `cost` ni campos internos.
const toPublic = (p) => ({
  id: p.id,
  brand: p.brand,
  model: p.model,
  puffs: p.puffs,
  description: p.description || '',
  ...(p.ficha && typeof p.ficha === 'object' ? { ficha: p.ficha } : {}),
  price: p.price,
  flavors: p.flavors,
  photo: p.photo,
  photoBox: p.photoBox || '',
  sample: p.sample,
  accent: p.accent,
  status: statusOf(p),
  order: Number(p.order) || 0,
});

const publicList = (list) =>
  (Array.isArray(list) ? list : [])
    .filter((p) => p && PUBLIC_STATUSES.includes(statusOf(p)))
    .map(toPublic)
    .sort((a, b) => a.order - b.order);

// Solo los 4 campos del vendedor, siempre texto.
export const vendedorPublico = (v) => {
  const x = v && typeof v === 'object' ? v : {};
  return Object.fromEntries(['nombre', 'identificacion', 'direccion', 'correo'].map((k) => [k, String(x[k] ?? '')]));
};

export function publicConfig(saved, vendedor) {
  const config = saved || {};
  return {
    ...(vendedor === undefined ? {} : { vendedor: vendedorPublico(vendedor) }),
    catalog: publicList(config.catalog || DEFAULT_CATALOG),
    cards: publicList(config.cards || DEFAULT_BULK),
    updatedAt: config.updatedAt || null,
  };
}

export default async function handler(req) {
  try {
    if (req.method !== 'GET') return respond({ error: 'Solo consulta. Edita desde el panel privado.' }, 405);
    const found = await getStore('neblua-site-config-v23').get('site-v23', { type: 'json', consistency: 'strong' });
    // Si Ajustes falla, el catálogo se sirve igual: /condiciones muestra los datos como pendientes.
    const ajustes = await leerAjustes().catch((e) => (console.error('site-config ajustes', e), null));
    return respond(publicConfig(found, ajustes?.vendedor ?? {}));
  } catch (e) {
    console.error(e);
    return respond({ error: 'No se pudo consultar el catálogo.' }, 500);
  }
}
