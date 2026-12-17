// Íconos SVG propios de la tienda (DESIGN.md §10): rejilla de 24, trazo 1,8, puntas redondas y currentColor.
// Se crean con createElementNS (nunca con HTML en texto). Decorativos (aria-hidden) salvo que reciban `etiqueta`.
const NS = 'http://www.w3.org/2000/svg';

// Trazos de cada ícono (atributo d de cada <path>), dibujados sobre la rejilla de 24 x 24.
export const TRAZOS = Object.freeze({
  bolsa: ['M5 8h14l-1.2 11.1a2 2 0 0 1-2 1.9H8.2a2 2 0 0 1-2-1.9L5 8Z', 'M9 8V6.5a3 3 0 0 1 6 0V8'],
  buscar: ['M17.5 11a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0Z', 'M16 16l4.5 4.5'],
  cerrar: ['M6 6l12 12', 'M18 6 6 18'],
  menos: ['M5 12h14'],
  mas: ['M12 5v14', 'M5 12h14'],
  whatsapp: [
    'M3.6 20.4l1.2-4.2a8.35 8.35 0 1 1 3.1 3.1Z',
    'M9 9.2c.2 2.9 2.9 5.6 5.8 5.8l1.2-1.6-1.9-1.1-.9.9a4.4 4.4 0 0 1-2.4-2.4l.9-.9-1.1-1.9Z',
  ],
  instagram: [
    'M8 3.5h8A4.5 4.5 0 0 1 20.5 8v8a4.5 4.5 0 0 1-4.5 4.5H8A4.5 4.5 0 0 1 3.5 16V8A4.5 4.5 0 0 1 8 3.5Z',
    'M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z',
    'M17 7h.01',
  ],
  check: ['M5 12.5l4.5 4.5L19 7.5'],
  alerta: ['M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0Z', 'M12 7.5v5', 'M12 16h.01'],
  copiar: [
    'M10 8h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Z',
    'M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2',
  ],
  atras: ['M19 12H5', 'M11 6l-6 6 6 6'],
  anterior: ['M15 5l-7 7 7 7'],
  siguiente: ['M9 5l7 7-7 7'],
  pausa: ['M9 6v12', 'M15 6v12'],
  reproducir: ['M8 5.5v13L18.5 12 8 5.5Z'],
  menu: ['M4 7h16', 'M4 12h16', 'M4 17h16'],
});

/**
 * Devuelve un <svg> del ícono `nombre`. Con `etiqueta` es una imagen con nombre accesible (role="img").
 * Un nombre desconocido es un error de programación.
 */
export function icono(nombre, { etiqueta } = {}) {
  const trazos = TRAZOS[nombre];
  if (!trazos) throw new Error(`Ícono desconocido: ${nombre}`);
  const svg = document.createElementNS(NS, 'svg');
  const atributos = {
    class: `icono icono-${nombre}`,
    viewBox: '0 0 24 24',
    width: '24',
    height: '24',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '1.8',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    focusable: 'false',
  };
  for (const [clave, valor] of Object.entries(atributos)) svg.setAttribute(clave, valor);
  if (etiqueta) {
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', String(etiqueta));
  } else svg.setAttribute('aria-hidden', 'true');
  for (const d of trazos) {
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}
