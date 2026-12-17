// Expiración de reservas vencidas. La usan la función programada y el panel (respaldo perezoso).
// Las reservas del inventario ya guardan `expiraEn` por número de pedido, así que sirven de
// índice de pendientes (no hace falta el blob `indice/pendientes` del §3).
import { contexto } from './contexto.mjs';
import { registrarAuditoria } from './auditoria.mjs';
import { consumir, leerInventario, liberar } from './inventario.mjs';
import { obtenerPedido, transicionar } from './pedidos.mjs';

export async function expirarVencidos(ahora = new Date(), ctx = contexto()) {
  const limite = ahora.getTime();
  const inv = await leerInventario(ctx);
  const vencidas = Object.entries(inv.reservas)
    .filter(([, r]) => Date.parse(r.expiraEn) <= limite)
    .map(([numero]) => numero);
  const res = { revisadas: vencidas.length, expirados: [], huerfanas: [], completadas: [], alertas: [] };
  for (const numero of vencidas) {
    const pedido = await obtenerPedido(numero, ctx);
    if (!pedido) {
      // Reserva huérfana (§10.2): el pedido nunca llegó a guardarse.
      const r = await liberar(numero, 'reserva huérfana', ctx);
      if (r.liberado) {
        res.huerfanas.push(numero);
        await registrarAuditoria('expiracion', `${numero}: reserva huérfana liberada`, 'sistema', ctx);
      }
      continue;
    }
    if (pedido.estado === 'pendiente_pago') {
      const r = await transicionar(numero, 'expirado', 'sistema', 'sistema', {}, ctx);
      if (r.pedido) res.expirados.push(numero);
      else res.alertas.push(numero);
      continue;
    }
    // Operación interrumpida: el pedido ya tiene la marca de stock, falta el inventario.
    if (pedido.stock === 'liberado' && ['cancelado', 'expirado'].includes(pedido.estado)) {
      const r = await liberar(numero, 'completar ' + pedido.estado, ctx);
      if (r.liberado) res.completadas.push(numero);
      continue;
    }
    if (pedido.stock === 'consumido' && ['pago_confirmado', 'enviado', 'entregado'].includes(pedido.estado)) {
      const r = await consumir(numero, ctx);
      if (r.consumido) res.completadas.push(numero);
      continue;
    }
    res.alertas.push(numero);
    await registrarAuditoria(
      'alerta',
      `${numero}: reserva vencida con el pedido en ${pedido.estado} (stock ${pedido.stock}); no se tocó el stock`,
      'sistema',
      ctx,
    );
  }
  return res;
}

// `?ahora=<ISO>` solo se acepta en `netlify dev` (NETLIFY_DEV exactamente 'true').
export function resolverAhora(url, env = process.env, ahoraReal = new Date()) {
  if (env?.NETLIFY_DEV !== 'true') return ahoraReal;
  let valor = null;
  try {
    valor = new URL(url).searchParams.get('ahora');
  } catch {
    return ahoraReal;
  }
  const t = Date.parse(valor || '');
  return Number.isFinite(t) ? new Date(t) : ahoraReal;
}
