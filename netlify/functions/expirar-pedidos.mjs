// Función programada (cada 15 min, UTC): expira pedidos pendientes vencidos y libera su stock,
// incluidas las reservas huérfanas. En producción no se puede invocar por URL; en `netlify dev`
// sí, y acepta `?ahora=<ISO>` para forzar la expiración (solo si NETLIFY_DEV === 'true').
import { expirarVencidos, resolverAhora } from './lib/expiracion.mjs';

export default async function handler(req) {
  try {
    const resultado = await expirarVencidos(resolverAhora(req.url, process.env));
    console.log('expirar-pedidos', JSON.stringify(resultado));
    return new Response(JSON.stringify(resultado), {
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  } catch (e) {
    console.error('expirar-pedidos', e);
    return new Response(JSON.stringify({ error: 'Fallo la expiración.' }), { status: 500 });
  }
}

export const config = { schedule: '*/15 * * * *' };
