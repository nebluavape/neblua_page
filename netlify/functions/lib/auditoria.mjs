// Auditoría: un evento por clave `AAAA-MM/<iso>-<uuid>` (solo agregar, sin conflictos).
import { randomUUID } from 'node:crypto';
import { ALMACENES, contexto } from './contexto.mjs';

const MES = /^\d{4}-(0[1-9]|1[0-2])$/;

// Nunca lanza: un fallo de auditoría no debe tumbar la operación principal.
export async function registrarAuditoria(tipo, detalle, por = 'sistema', ctx = contexto()) {
  const en = new Date().toISOString();
  // Los ':' del ISO se cambian por '-' para que la clave sea segura como ruta en cualquier sistema.
  const key = `${en.slice(0, 7)}/${en.replace(/:/g, '-')}-${randomUUID()}`;
  const evento = { en, por: String(por).slice(0, 40), tipo: String(tipo).slice(0, 40), detalle };
  try {
    await ctx.store(ALMACENES.auditoria).setJSON(key, evento, { onlyIfNew: true });
  } catch (e) {
    console.error('auditoria', e);
  }
  return evento;
}

export async function listarAuditoria(mes, ctx = contexto()) {
  if (!MES.test(mes || '')) return [];
  const store = ctx.store(ALMACENES.auditoria);
  const { blobs = [] } = await store.list({ prefix: mes + '/' });
  const eventos = await Promise.all(blobs.map((b) => store.get(b.key, { type: 'json', consistency: 'strong' })));
  return eventos.filter(Boolean).sort((a, b) => String(b.en).localeCompare(String(a.en)));
}
