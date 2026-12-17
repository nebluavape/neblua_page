// Tarjeta de producto del catálogo normal (DESIGN.md §9), compartida por /catalogo, los destacados del inicio y la
// página de producto. Es solo presentación: sin selects ni botones; toda la tarjeta enlaza a /producto/<slug>.
// Se construye con createElement/textContent (nunca con HTML en texto).
import { BULK_META, rutaProducto } from './catalogo.js';
import { conStock } from './disponibilidad.js';
import { visualProducto } from './productos-visual.js';
import { formatCOP } from './ui.js';
import { nombreProducto, puffsCorto } from '../comun/formato.js';

const HEX = /^#[0-9a-fA-F]{6}$/;
const FOTO_LADO = 900; // Las fotos recortadas de assets/productos son cuadradas.

function elemento(etiqueta, clase, texto) {
  const el = document.createElement(etiqueta);
  if (clase) el.className = clase;
  if (texto !== undefined) el.textContent = texto;
  return el;
}

/** Precio más bajo de la referencia en Compra 5+ (precio real de BULK_META), o null si no existe allí. */
export function precioPorMayor(p) {
  const precios = [BULK_META[p.id]?.price].filter((n) => Number.isFinite(n) && n > 0);
  return precios.length ? Math.min(...precios) : null;
}

/** Sincroniza `data-agotado` y la etiqueta `<p class="tarjeta-agotado">Agotado</p>` según el stock de la referencia. */
export function actualizarDisponibilidad(tarjeta, p) {
  const agotado = !conStock(p);
  if (agotado) tarjeta.dataset.agotado = 'true';
  else delete tarjeta.dataset.agotado;
  const etiqueta = tarjeta.querySelector('.tarjeta-agotado');
  if (agotado && !etiqueta) tarjeta.append(elemento('p', 'tarjeta-agotado', 'Agotado'));
  else if (!agotado && etiqueta) etiqueta.remove();
}

/** `<article class="tarjeta-producto" data-prueba="tarjeta-producto" data-id>` para un producto del catálogo normal. */
export function tarjetaProducto(p) {
  const nombre = nombreProducto(p.brand, p.model);
  const visual = visualProducto(p);

  const tarjeta = elemento('article', 'tarjeta-producto');
  tarjeta.dataset.prueba = 'tarjeta-producto';
  tarjeta.dataset.id = p.id;
  if (HEX.test(visual.glow)) tarjeta.style.setProperty('--glow', visual.glow);

  const foto = elemento('img', 'tarjeta-foto tarjeta-producto-foto');
  foto.src = visual.foto || p.photo;
  foto.width = FOTO_LADO;
  foto.height = FOTO_LADO;
  foto.loading = 'lazy';
  foto.decoding = 'async';
  foto.alt = nombre.completo;
  foto.addEventListener(
    'error',
    () => {
      // La foto recortada falló: se prueba con la del catálogo antes de dejar el hueco.
      if (p.photo && !foto.src.endsWith(p.photo)) foto.src = p.photo;
    },
    { once: true },
  );

  const enlace = elemento('a', 'tarjeta-producto-enlace', nombre.modelo || nombre.completo);
  enlace.href = rutaProducto(p);
  const titulo = elemento('h3', 'tarjeta-nombre display-s');
  titulo.append(enlace);

  const puffs = puffsCorto(p.puffs);
  const marca = elemento('p', 'tarjeta-marca', nombre.marca || p.brand);
  if (puffs) {
    // "5K puffs" se queda junto: en tarjetas angostas salta de línea como una sola pieza.
    marca.append(' · ', elemento('span', 'tarjeta-puffs', puffs + ' puffs'));
  }

  tarjeta.append(foto, marca, titulo, elemento('p', 'tarjeta-precio precio', formatCOP(p.price)));

  const mayor = precioPorMayor(p);
  if (mayor !== null) tarjeta.append(elemento('p', 'tarjeta-mayor', `Desde ${formatCOP(mayor)} por mayor`));
  actualizarDisponibilidad(tarjeta, p);
  return tarjeta;
}
