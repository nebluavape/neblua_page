// Puente ESM del plugin SplitText de GSAP 3.15.0 (archivo oficial sin modificar, ver VENDOR.md).
import { gsap } from './gsap.js';
import { cargarScript } from './cargar-script.js';

await cargarScript(new URL('./gsap-3.15.0/SplitText.min.js', import.meta.url));

export const SplitText = globalThis.SplitText;
gsap.registerPlugin(SplitText);
export default SplitText;
