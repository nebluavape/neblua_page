// Contexto inyectable de la lógica del servidor: almacenes, espera entre reintentos y entorno.
// Producción usa Netlify Blobs; los tests pasan un almacén falso en memoria.
import { getStore } from '@netlify/blobs';

export const ALMACENES = Object.freeze({
  pedidos: 'neblua-pedidos-v31',
  inventario: 'neblua-inventario-v31',
  ajustes: 'neblua-ajustes-v31',
  auditoria: 'neblua-auditoria-v31',
  // Almacenes antiguos: solo lectura desde la lógica nueva.
  ordersV25: 'neblua-orders-v25',
  siteConfig: 'neblua-site-config-v23',
});

export const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

// Consistencia fuerte en TODO el almacén (ADR-029): en producción `list()` no acepta la opción por
// llamada y, con la consistencia eventual por defecto, un pedido recién creado o cambiado tardaba
// hasta 60 s en aparecer en la lista del panel (hallado en staging; `netlify dev` siempre es fuerte).
export function contexto(extra = {}) {
  return {
    store: (nombre) => getStore({ name: nombre, consistency: 'strong' }),
    esperar: dormir,
    env: process.env,
    ...extra,
  };
}

// Errores de datos enviados por el usuario: el handler los convierte en 400 con su mensaje.
export class ErrorValidacion extends Error {}
