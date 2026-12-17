// Mapa visual de productos (DESIGN.md §2.2): foto recortada con alfa y color de luz (glow) por id del catálogo.
// Un producto nuevo que no esté en el mapa usa su `photo` y su `accent` del catálogo.
const CARPETA = '/assets/productos/';

export const VISUALES = Object.freeze({
  mo: { foto: 'lost-mary-mo5000-frozen-edition.webp', glow: '#ff443f' },
  os: { foto: 'lost-mary-os5000.webp', glow: '#ff3f75' },
  snoopy: { foto: 'snoopysmoke-15000-extra-tank.webp', glow: '#b8ff3f' },
  space: { foto: 'space-max-bx8000-nova.webp', glow: '#3f64ff' },
  eb: { foto: 'ebcreate-bc-pro-2026-40000.webp', glow: '#d73fff' },
  angel: { foto: 'lost-angel-mate-50000.webp', glow: '#3f77ff' },
  death: { foto: 'death-row-vapes-lush-ice-5000.webp', glow: '#bfff3f' },
  bugatti: { foto: 'aroma-king-bugatti-spaceship-17000.webp', glow: '#ff2c7a' },
  bang: { foto: 'bang-leader-32000.webp', glow: '#ff373d' },
});

/** `{ foto, glow }` del producto: la foto recortada y el glow de §2.2, o `photo` y `accent` si no está en el mapa. */
export function visualProducto(p) {
  const visual = Object.hasOwn(VISUALES, p?.id ?? '') ? VISUALES[p.id] : null;
  if (visual) return { foto: CARPETA + visual.foto, glow: visual.glow };
  return { foto: p?.photo ?? '', glow: p?.accent ?? '' };
}
