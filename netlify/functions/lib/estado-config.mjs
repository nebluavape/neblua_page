// Indicador de configuración del panel (§11.5): solo booleanos y conteos, nunca valores.
import { etagNativo } from './blobs.mjs';
import { ALMACENES, contexto } from './contexto.mjs';
import { leerAjustesGuardados, origenWhatsapp } from './ajustes.mjs';
import { leerCatalogos, resumenStock } from './catalogo.mjs';
import { leerInventario } from './inventario.mjs';

export async function estadoConfiguracion(ctx = contexto()) {
  const env = ctx.env || {};
  const [guardado, catalogos, inv, etag] = await Promise.all([
    leerAjustesGuardados(ctx),
    leerCatalogos(ctx),
    leerInventario(ctx),
    etagNativo(ctx.store(ALMACENES.inventario), 'inventario'),
  ]);
  const { sabores, conStock, sinStock } = resumenStock(catalogos, inv.stock);
  const origen = origenWhatsapp(guardado, env);
  const v = guardado?.vendedor || {};
  const estado = {
    turnstile: { siteKey: !!env.NEBLUA_TURNSTILE_SITE_KEY, secret: !!env.NEBLUA_TURNSTILE_SECRET },
    whatsapp: { configurado: !!origen, origen },
    pagos: { nequi: !!guardado?.nequi?.llave, breb: !!guardado?.breb?.llave },
    stock: { sabores, conStock, sinStock },
    vendedor: { completo: !!(v.nombre && v.identificacion && v.correo) },
    // Informativo, no es crítico: en `netlify dev` siempre es false (ADR-015).
    blobs: { etagNativo: etag },
  };
  const criticos = [];
  if (!estado.turnstile.siteKey || !estado.turnstile.secret) criticos.push('turnstile');
  if (!estado.whatsapp.configurado) criticos.push('whatsapp');
  if (!estado.pagos.nequi && !estado.pagos.breb) criticos.push('pagos');
  if (conStock === 0) criticos.push('stock');
  if (!estado.vendedor.completo) criticos.push('vendedor');
  return { ...estado, criticos };
}
