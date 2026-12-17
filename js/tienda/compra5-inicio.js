// Banner de Compra 5+ del inicio: una referencia real con precio por mayor y stock. La regla es de 5 o más de la misma
// referencia; la misma foto repetida no insinúa sabores distintos. Sin referencia, el banner queda solo con su texto.
import { BULK_META, catalog } from './catalogo.js';
import { conStock } from './disponibilidad.js';
import { referenciaCompra5 } from './hero-referencias.js';
import { visualProducto } from './productos-visual.js';
import { formatCOP } from './ui.js';
import { nombreProducto } from '../comun/formato.js';

const HEX = /^#[0-9a-fA-F]{6}$/;
const UNIDADES = 5;

// La ola corre una sola vez, cuando la escena entra a pantalla (ver .compra5-ola en css/paginas/inicio.css).
function olaAlEntrar(escena) {
  new IntersectionObserver(
    ([entrada], observador) => {
      if (!entrada.isIntersecting) return;
      escena.classList.add('compra5-ola');
      observador.disconnect();
    },
    { threshold: 0.4 },
  ).observe(escena);
}

export function pintarCompra5(raiz = document.getElementById('bannerCompra5')) {
  if (!raiz) return;
  const p = referenciaCompra5(catalog, (x) => BULK_META[x.id]?.price, conStock);
  const escena = raiz.querySelector('.compra5-escena');
  escena.hidden = !p;
  raiz.querySelector('#compra5Dato').hidden = !p;
  if (!p) return;
  const visual = visualProducto(p);
  if (HEX.test(visual.glow)) raiz.style.setProperty('--glow', visual.glow);
  const fotos = Array.from({ length: UNIDADES }, (_, i) => {
    const foto = document.createElement('img');
    foto.className = 'compra5-unidad';
    foto.style.setProperty('--i', String(i));
    foto.src = visual.foto || p.photo;
    foto.width = 900;
    foto.height = 900;
    foto.loading = 'lazy';
    foto.decoding = 'async';
    foto.alt = '';
    return foto;
  });
  raiz.querySelector('#compra5Unidades').replaceChildren(...fotos);
  raiz.querySelector('#compra5Detal').textContent = formatCOP(p.price) + ' al detal';
  raiz.querySelector('#compra5Mayor').textContent = formatCOP(BULK_META[p.id].price) + ' c/u por mayor';
  raiz.querySelector('#compra5Referencia').textContent = nombreProducto(p.brand, p.model).completo;
  olaAlEntrar(escena);
}
