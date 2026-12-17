import { getStore } from '@netlify/blobs';
export default async function handler(req) {
  try {
    if (req.method !== 'GET') return new Response('No permitido', { status: 405 });
    const id = new URL(req.url).searchParams.get('key') || '';
    if (!/^[a-f0-9-]{36}$/.test(id)) return new Response('No encontrado', { status: 404 });
    const data = await getStore('neblua-product-images-v30').get(id, { type: 'text' });
    if (!data) return new Response('No encontrado', { status: 404 });
    const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(data);
    if (!match) return new Response('Archivo inválido', { status: 500 });
    return new Response(Buffer.from(match[2], 'base64'), {
      headers: {
        'Content-Type': 'image/' + match[1],
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (e) {
    console.error('media', e);
    return new Response('No disponible', { status: 500 });
  }
}
