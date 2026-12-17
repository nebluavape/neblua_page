// Compresión de fotos en el navegador: canvas → WebP, bajando calidad y tamaño hasta ≤ 400 KB.
import { bytesDataUrl, dimensionesCompresion, LIMITE_FOTO, siguienteIntento } from './logica.js';

const TIPOS = ['image/jpeg', 'image/png', 'image/webp'];

export async function comprimirFoto(archivo) {
  if (!archivo) return null;
  if (!TIPOS.includes(archivo.type)) throw Error('Solo JPG, PNG o WebP.');
  const imagen = await createImageBitmap(archivo);
  try {
    const canvas = document.createElement('canvas'),
      g = canvas.getContext('2d');
    for (let paso = siguienteIntento(null); paso; paso = siguienteIntento(paso)) {
      const { ancho, alto } = dimensionesCompresion(imagen.width, imagen.height, paso.lado);
      canvas.width = ancho;
      canvas.height = alto;
      g.clearRect(0, 0, ancho, alto);
      g.drawImage(imagen, 0, 0, ancho, alto);
      const url = canvas.toDataURL('image/webp', paso.calidad);
      // Navegadores sin WebP en canvas devuelven PNG: no se envía.
      if (!url.startsWith('data:image/webp')) throw Error('Este navegador no puede convertir a WebP.');
      if (bytesDataUrl(url) <= LIMITE_FOTO) return url;
    }
    throw Error('No se pudo bajar la foto a 400 KB. Usa una imagen más pequeña.');
  } finally {
    imagen.close?.();
  }
}
