// Puente ESM del plugin ScrollTrigger de GSAP 3.15.0 (archivo oficial sin modificar, ver VENDOR.md).
import { gsap } from './gsap.js';
import { cargarScript } from './cargar-script.js';

await cargarScript(new URL('./gsap-3.15.0/ScrollTrigger.min.js', import.meta.url));

export const ScrollTrigger = globalThis.ScrollTrigger;
gsap.registerPlugin(ScrollTrigger);
export default ScrollTrigger;
