// Puente ESM del plugin Flip de GSAP 3.15.0 (archivo oficial sin modificar, ver VENDOR.md).
import { gsap } from './gsap.js';
import { cargarScript } from './cargar-script.js';

await cargarScript(new URL('./gsap-3.15.0/Flip.min.js', import.meta.url));

export const Flip = globalThis.Flip;
gsap.registerPlugin(Flip);
export default Flip;
