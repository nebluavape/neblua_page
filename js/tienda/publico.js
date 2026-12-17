// Datos públicos de /orders?view=public (todas las páginas): stock público (window.nebluaStock), WhatsApp de la
// tienda para los enlaces [data-whatsapp] (ADR-009) y la llave pública de Turnstile que usa /pedido.
import { $$ } from './ui.js';
import { waLink } from './whatsapp.js';

const ORDERS_URL = '/.netlify/functions/orders';
export const SERVER_ERROR = 'No se pudo comunicar con el servidor de pedidos. Intenta de nuevo.';

// Número de WhatsApp de la tienda ('' si no hay o no cargó).
export let storeWhatsapp = '';

// Llama a /orders. Si el servidor responde con error, lanza su mensaje tal cual.
export async function orderApi(method, body, query = '') {
  let response;
  try {
    response = await fetch(ORDERS_URL + query, {
      method,
      cache: 'no-store',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw Error(SERVER_ERROR);
  }
  let data = {};
  try {
    data = await response.json();
  } catch {}
  if (!response.ok) throw Error(typeof data.error === 'string' && data.error ? data.error : SERVER_ERROR);
  return data;
}

// Enlaces de WhatsApp de la tienda (cabecera, pie y cotización al por mayor): se ocultan sin número.
function applyStoreWhatsapp(numero) {
  storeWhatsapp = typeof numero === 'string' ? numero.trim() : '';
  for (const link of $$('[data-whatsapp]')) {
    const href = waLink(storeWhatsapp, link.dataset.whatsapp);
    if (href) link.href = href;
    else link.removeAttribute('href');
    (link.closest('[data-whatsapp-box]') || link).hidden = !href;
  }
}

/**
 * Carga los datos públicos, publica el stock y rellena los enlaces de WhatsApp. Devuelve los datos, o null si no
 * cargaron (los enlaces quedan ocultos y el stock sin datos).
 */
export async function cargarPublico() {
  try {
    const data = await orderApi('GET', null, '?view=public');
    window.nebluaStock = data.inventory && typeof data.inventory === 'object' ? data.inventory : {};
    applyStoreWhatsapp(data.whatsapp);
    return data;
  } catch {
    applyStoreWhatsapp('');
    return null;
  }
}
