// Entrada de la página de inicio (DESIGN.md §12.1): hero coreografiado con neblina, fila de marcas, destacados,
// banner de Compra 5+ con su momento de scroll y "Cómo comprar".
//
// Carga de la capa de movimiento (DESIGN.md §6.6): js/motion.js (y con él GSAP) se pide con import() en cuanto corre
// este módulo (sin modulepreload: ver paginas/inicio.html); no es parte del grafo estático, así que el resto de la
// página (catálogo, carrito, marcas) no espera a GSAP. El hero se ve completo sin JS y su foto (el LCP) nunca se oculta:
// la entrada solo lo realza. Si GSAP llega tarde, el respaldo CSS de 1,5 s ya mostró el hero y la entrada no se repite.
import { iniciarTienda } from '../main.js';
import { catalog } from '../catalogo.js';
import {
  conectarHero,
  elegirDestacados,
  heroSinCatalogo,
  mostrarMarcaHero,
  mostrarProductoHero,
} from '../inicio-hero.js';
import { $ } from '../ui.js';

// Momento en que el respaldo CSS de la espera ya muestra el hero (ms desde el inicio de la navegación).
const LIMITE_ENTRADA_MS = 1500;
// Espera máxima al stock público antes de elegir el destacado sin él (si /orders falla o tarda).
const ESPERA_STOCK_MS = 4000;

const hero = $('.escaparate');
const banner = $('#bannerCompra5');
const raizHtml = document.documentElement;
const quitarEspera = () => raizHtml.classList.remove('hero-espera');
// La espera de la entrada (css/paginas/inicio.css) rige desde el primer pintado; desde aquí la sostiene .hero-espera,
// que entradaHero() quita al empezar. Pasado el respaldo de 1,5 s ya no se vuelve a ocultar nada.
if (performance.now() <= LIMITE_ENTRADA_MS) raizHtml.classList.add('hero-espera');
raizHtml.classList.add('hero-js');

// El WhatsApp flotante descansa mientras los controles del hero están en pantalla (css/componentes.css).
const controlesHero = $('.escaparate .pie');
if (controlesHero && 'IntersectionObserver' in window) {
  raizHtml.classList.add('flotante-en-reposo');
  new IntersectionObserver(([entrada]) => {
    raizHtml.classList.toggle('flotante-en-reposo', entrada.isIntersecting);
  }).observe(controlesHero);
}

// ------------------------------------------------------------------ Movimiento
const promesaMovimiento = import('../../motion.js');

promesaMovimiento.then(
  async (m) => {
    m.neblina(hero);
    // El respaldo CSS ya mostró el hero: no se vuelve a ocultar para repetir la entrada.
    if (performance.now() > LIMITE_ENTRADA_MS) return quitarEspera();
    const limpiar = await m.entradaHero(hero);
    // GSAP, SplitText o las fuentes llegaron después del respaldo: se revierte la entrada (sin pintar el estado
    // inicial, porque esto corre en la misma tarea) y el hero queda quieto y completo.
    if (performance.now() > LIMITE_ENTRADA_MS) limpiar();
  },
  // Sin js/motion.js el respaldo CSS muestra el hero; se quita la espera para no depender de él.
  quitarEspera,
);

// El momento con ScrollTrigger del hero (§6.5) y lo diferido, cuando el navegador queda libre después de `load`.
function enReposo(fn) {
  const libre = () =>
    globalThis.requestIdleCallback ? requestIdleCallback(fn, { timeout: 2000 }) : setTimeout(fn, 200);
  if (document.readyState === 'complete') libre();
  else window.addEventListener('load', libre, { once: true });
}
enReposo(() =>
  promesaMovimiento
    .then(async (m) => {
      await m.momentoScroll('hero', hero);
      await decidido;
      if (estado.referencias?.length) {
        const { iniciarRotacion } = await diferidos();
        rotacion = iniciarRotacion(estado.referencias);
      }
      const { pintarCompra5 } = await diferidos();
      pintarCompra5(banner);
    })
    .catch(() => {}),
);

// ------------------------------------------------------------------ Destacados y producto del hero
const trasCarga = new Promise((listo) =>
  document.readyState === 'complete' ? listo() : window.addEventListener('load', listo, { once: true }),
);
let promesaDiferidos;
function diferidos() {
  promesaDiferidos ??= trasCarga.then(() => import('../inicio-diferido.js'));
  return promesaDiferidos;
}

const estado = { catalogo: false, stock: false, esperaVencida: false };
let rotacion = null;
let avisarDecidido;
const decidido = new Promise((listo) => (avisarDecidido = listo));

async function pintarDestacados(destacados) {
  const rejilla = $('#destacadosRejilla');
  if (!rejilla) return;
  try {
    const { tarjetaProducto } = await diferidos();
    rejilla.replaceChildren(...destacados.map(tarjetaProducto));
    rejilla.removeAttribute('aria-busy');
    rejilla.closest('section').hidden = destacados.length === 0;
  } catch {
    rejilla.replaceChildren();
    rejilla.removeAttribute('aria-busy');
    $('#destacadosError').hidden = false;
  }
}

// Se elige con el catálogo y el stock público cargados (o sin stock pasada la espera, si /orders falla).
function decidir() {
  if (!estado.catalogo || !(estado.stock || estado.esperaVencida)) return;
  const { referencias, destacados } = elegirDestacados(catalog);
  estado.referencias = referencias;
  if (rotacion) rotacion.actualizar(referencias);
  else if (referencias.length) mostrarProductoHero(referencias[0]);
  else mostrarMarcaHero();
  pintarDestacados(destacados).finally(avisarDecidido);
}
setTimeout(() => {
  estado.esperaVencida = true;
  decidir();
}, ESPERA_STOCK_MS);

diferidos()
  .then((m) => m.prepararTransicionFoto())
  .catch(() => {});
iniciarTienda({
  conectar: conectarHero,
  pintar() {
    diferidos()
      .then((m) => m.pintarMarcas())
      .catch(() => {});
  },
  listo() {
    estado.catalogo = true;
    decidir();
  },
  alCargarPublico() {
    estado.stock = true;
    decidir();
  },
  alFallar() {
    $('#marcasLista')?.replaceChildren();
    heroSinCatalogo();
    const rejilla = $('#destacadosRejilla');
    rejilla?.replaceChildren();
    rejilla?.removeAttribute('aria-busy');
    $('#destacadosError').hidden = false;
  },
});
