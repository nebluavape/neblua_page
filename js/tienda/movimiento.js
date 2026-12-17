// Acceso diferido a js/motion.js (y con él GSAP) para la tienda. Se carga con import() cuando el navegador queda
// libre tras `load`, o en la primera interacción que lo necesite (abrir el panel o el menú, vaciar, volar, un aviso).
// Así el JS inicial de cada página cabe en el presupuesto de DESIGN.md §6.6 (60 KB gzip). Si motion.js tarda más de
// 400 ms o falla, cada acción usa un respaldo local sin animación (RESPALDO): el carrito, el menú, el vaciado y los
// avisos nunca dependen de la capa de movimiento.
import { $ } from './ui.js';

// Espera máxima a js/motion.js antes de usar el respaldo.
const ESPERA_MOVIMIENTO_MS = 400;
let moduloMovimiento = null;
let promesaMovimiento = null;
// Carga js/motion.js una sola vez. Si falla, se olvida la promesa para reintentar en la siguiente interacción.
function cargarMovimiento() {
  promesaMovimiento ??= import('../motion.js').then(
    (m) => (moduloMovimiento = m),
    (error) => {
      promesaMovimiento = null;
      throw error;
    },
  );
  return promesaMovimiento;
}
// Respaldo sin animación con la misma forma mínima que se usa de js/motion.js. Todas las funciones devuelven promesas.
const RESPALDO = Object.freeze({
  async abrirPanel(p) {
    if (!p.open) p.showModal();
    p.dataset.abierto = 'true';
  },
  async cerrarPanel(p) {
    delete p.dataset.abierto;
    if (p.open) p.close();
  },
  async abrirModal(d) {
    if (!d.open) d.showModal();
  },
  async cerrarModal(d) {
    if (d.open) d.close();
  },
  async volarAlCarrito() {},
  async reordenarConFlip(_items, cambiar) {
    cambiar();
  },
  // Mismo estado final que progreso() de js/motion.js sin GSAP.
  progreso(barra, valor) {
    if (!barra) return;
    const v = Math.min(1, Math.max(0, Number(valor) || 0));
    const max = Number(barra.getAttribute('aria-valuemax')) || 100;
    const min = Number(barra.getAttribute('aria-valuemin')) || 0;
    barra.setAttribute('aria-valuenow', String(Math.round(min + v * (max - min))));
    barra.classList.toggle('barra-progreso-completa', v >= 1);
    const relleno = barra.querySelector('.barra-progreso-relleno');
    if (relleno) relleno.style.transform = `scaleX(${v})`;
  },
  async cruzar(a, b) {
    if (!a || !b) return;
    a.style.opacity = '0';
    a.style.visibility = 'hidden';
    b.style.opacity = '1';
    b.style.visibility = 'visible';
  },
  async cambioHero({ sale, entra, aplicar } = {}) {
    if (sale && entra) {
      sale.style.opacity = '0';
      sale.style.visibility = 'hidden';
      entra.style.opacity = '1';
      entra.style.visibility = 'visible';
    }
    aplicar?.();
  },
  toast(texto) {
    // Al menos se anuncia (status sr-only de parciales/globales.html).
    const estado = $('#cart-feedback');
    if (estado) estado.textContent = String(texto);
  },
});
/**
 * js/motion.js si ya cargó o llega antes de `ms`; si no (lento o fallido), el respaldo local. Si llega tarde, la
 * siguiente interacción ya usa el módulo real.
 */
export function movimiento(ms = ESPERA_MOVIMIENTO_MS) {
  if (moduloMovimiento) return Promise.resolve(moduloMovimiento);
  return Promise.race([
    cargarMovimiento().catch(() => RESPALDO),
    new Promise((listo) => setTimeout(() => listo(RESPALDO), ms)),
  ]);
}
/** Toast de js/motion.js (DESIGN.md §9); sin motion.js el texto se anuncia en #cart-feedback y no se pierde. */
export function toast(texto, opciones) {
  movimiento().then((m) => m.toast(texto, opciones));
}
/** Precarga de js/motion.js cuando el navegador queda libre después de `load`. */
export function precargarMovimiento() {
  const precargar = () => cargarMovimiento().catch(() => {});
  const libre = () =>
    globalThis.requestIdleCallback ? requestIdleCallback(precargar, { timeout: 2000 }) : setTimeout(precargar, 200);
  if (document.readyState === 'complete') libre();
  else window.addEventListener('load', libre, { once: true });
}
