// Disponibilidad pública de una referencia: única regla para inicio, catálogo y producto.
import { stockOf } from './carrito.js';

/** El sabor se puede pedir: la referencia no está agotada y su stock público no es 0 (sin datos cuenta como sí). */
export const disponible = (p, sabor) => p.status !== 'agotado' && stockOf(p.id, sabor) !== 0;
/** La referencia tiene al menos un sabor disponible. */
export const conStock = (p) => p.flavors.some((s) => disponible(p, s));
