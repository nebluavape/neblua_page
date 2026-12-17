// Lectura con ETag y ciclo leer-modificar-escribir condicional sobre Netlify Blobs.
import { dormir } from './contexto.mjs';

const ESPERAS_MS = [50, 150, 400];

// Usa el ETag de getWithMetadata (producción). Solo si falta (el BlobsServer local de
// `netlify dev` no envía ETag en GET), lo obtiene con list() ANTES de volver a leer los datos:
// si alguien escribe entre ambas llamadas, el ETag queda viejo y la escritura condicional falla
// (se reintenta), nunca al revés.
export async function leerConEtag(store, key) {
  const r = await store.getWithMetadata(key, { type: 'json', consistency: 'strong' });
  if (!r) return { data: null, etag: null };
  if (r.etag) return { data: r.data ?? null, etag: r.etag };
  // En producción no debería pasar: el aviso en los logs permite comprobarlo en staging.
  console.warn('blobs: lectura sin ETag, se usa list()', key);
  const { blobs = [] } = (await store.list({ prefix: key })) || {};
  const etag = blobs.find((b) => b.key === key)?.etag || null;
  const r2 = await store.getWithMetadata(key, { type: 'json', consistency: 'strong' });
  if (!r2) return { data: null, etag: null };
  return { data: r2.data ?? null, etag };
}

// Diagnóstico (ADR-015): true si la lectura trae ETag nativo (producción), false si no (BlobsServer
// local, que obliga a usar list()), null si la clave no existe todavía.
export async function etagNativo(store, key) {
  const r = await store.getWithMetadata(key, { type: 'json', consistency: 'strong' });
  return r ? Boolean(r.etag) : null;
}

// fn(valor) modifica `valor` en el lugar y puede devolver:
//   { error, ... }       → aborta sin escribir y se devuelve tal cual.
//   { sinCambios: true } → no escribe (operación idempotente que no aplica).
//   cualquier otro objeto → se escribe y se devuelve { ok: true, ...resultado }.
// Si los intentos se agotan por conflictos, devuelve { conflicto: true }.
export async function actualizar(store, key, fn, { intentos = 3, esperar = dormir, inicial = () => ({}) } = {}) {
  for (let i = 0; i < intentos; i++) {
    if (i > 0) await esperar(ESPERAS_MS[Math.min(i - 1, ESPERAS_MS.length - 1)] + Math.floor(Math.random() * 40));
    const { data, etag } = await leerConEtag(store, key);
    const valor = data ?? inicial();
    const resultado = (await fn(valor, { existe: data !== null })) || {};
    if (resultado.error) return resultado;
    if (resultado.sinCambios) return { ok: true, ...resultado };
    const escrito = await store.setJSON(key, valor, etag ? { onlyIfMatch: etag } : { onlyIfNew: true });
    if (escrito?.modified) return { ok: true, ...resultado };
  }
  return { conflicto: true };
}
