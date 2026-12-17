// Prototipo de la entrada del hero y la neblina (Fase 2, Etapa A).
// Usa los mismos presets que tendrá js/motion.js (DESIGN.md §6). No es código de producción.
import { gsap } from 'gsap';
import { SplitText } from 'gsap/SplitText';

const CURVA = { salida: 'expo.out', suave: 'power3.out', vaiven: 'sine.inOut' };
const DURACION = { rapida: 0.18, base: 0.32, entrada: 0.9, larga: 1.1 };

const PRODUCTOS = {
  eb: {
    foto: '/assets/productos/ebcreate-bc-pro-2026-40000.webp',
    glow: '#d73fff',
    marca: 'EBCREATE · 40K puffs',
    nombre: 'BC PRO 2026',
    precio: 45000,
  },
  os: {
    foto: '/assets/productos/lost-mary-os5000.webp',
    glow: '#ff3f75',
    marca: 'LOST MARY · 5K puffs',
    nombre: 'OS5000',
    precio: 31000,
  },
  space: {
    foto: '/assets/productos/space-max-bx8000-nova.webp',
    glow: '#3f64ff',
    marca: 'SPACE MAX · 8K puffs',
    nombre: 'BX8000 NOVA',
    precio: 25000,
  },
};

const $ = (s) => document.querySelector(s);
const cop = (n) => '$' + n.toLocaleString('es-CO');
const mm = gsap.matchMedia();
let entrada;

// Neblina: cada capa deriva en x/y y respira en opacidad, con duraciones largas y desfasadas.
function neblina() {
  const capas = gsap.utils.toArray('.capa');
  const tweens = capas.map((capa, i) =>
    gsap.to(capa, {
      xPercent: i % 2 ? -9 : 9,
      yPercent: i % 2 ? 6 : -5,
      scaleX: 1.08,
      opacity: 0.55,
      duration: 16 + i * 4.5,
      ease: CURVA.vaiven,
      repeat: -1,
      yoyo: true,
      delay: -i * 3,
    }),
  );
  return () => tweens.forEach((t) => t.kill());
}

function crearEntrada() {
  const split = SplitText.create('.titulo', {
    type: 'lines,words,chars',
    mask: 'lines',
    linesClass: 'linea',
  });
  const tl = gsap.timeline({ defaults: { ease: CURVA.salida } });
  tl.from('.capa', { opacity: 0, duration: 1.4, stagger: 0.08, ease: CURVA.suave }, 0)
    .from(split.chars, { yPercent: 110, duration: DURACION.entrada, stagger: 0.022 }, 0.1)
    .from('.dispositivo', { y: 70, scale: 0.94, autoAlpha: 0, duration: DURACION.larga }, 0.32)
    .from('.piso', { scaleX: 0.4, autoAlpha: 0, duration: DURACION.larga }, 0.4)
    .from('.pie > *', { y: 18, autoAlpha: 0, duration: 0.6, stagger: 0.07, ease: CURVA.suave }, 0.72);
  return { tl, split };
}

// SplitText mide líneas: se espera a las fuentes (máx. 700 ms para no frenar el LCP).
await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 700))]);

mm.add(
  { movimiento: '(prefers-reduced-motion: no-preference)', reducido: '(prefers-reduced-motion: reduce)' },
  (ctx) => {
    document.documentElement.classList.remove('hero-espera');
    if (ctx.conditions.reducido) return; // Versión reducida: todo visible y quieto, sin neblina en movimiento.
    entrada = crearEntrada();
    const pararNeblina = neblina();
    return () => {
      pararNeblina();
      entrada.split.revert();
      entrada = null;
    };
  },
);

// Cambio de producto: fundido corto (solo opacidad), el color se cambia con todo invisible.
function mostrar(id) {
  const p = PRODUCTOS[id];
  const aplicar = () => {
    document.documentElement.style.setProperty('--glow', p.glow);
    $('.dispositivo').src = p.foto;
    $('.ficha-marca').textContent = p.marca;
    $('.ficha-nombre').textContent = p.nombre;
    $('.ficha-precio').firstChild.textContent = cop(p.precio) + ' ';
  };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return aplicar();
  gsap
    .timeline()
    .to(['.dispositivo', '.piso', '.neblina'], { autoAlpha: 0, duration: DURACION.base, ease: CURVA.suave })
    .add(aplicar)
    .to(['.dispositivo', '.piso', '.neblina'], { autoAlpha: 1, duration: 0.6, ease: CURVA.salida });
}

document.querySelectorAll('[data-producto]').forEach((b) =>
  b.addEventListener('click', () => {
    document.querySelectorAll('[data-producto]').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
    mostrar(b.dataset.producto);
  }),
);
$('[data-repetir]').addEventListener('click', () => entrada?.tl.restart());
// ?captura oculta los controles y salta la entrada al final (capturas estables)
const params = new URLSearchParams(location.search);
if (params.has('captura')) {
  $('.proto').hidden = true;
  entrada?.tl.progress(1);
}
if (params.get('producto')) mostrar(params.get('producto'));
