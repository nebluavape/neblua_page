// Puente ESM para GSAP 3.15.0: carga el archivo oficial sin modificar (ver VENDOR.md) y exporta el global.
// Todo el proyecto importa 'gsap' por el importmap; nunca la ruta del archivo con versión.
import { cargarScript } from './cargar-script.js';

await cargarScript(new URL('./gsap-3.15.0/gsap.min.js', import.meta.url));

export const gsap = globalThis.gsap;
export default gsap;
