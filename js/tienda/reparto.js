// Reparto de Compra 5+ surtida, sin DOM: la persona elige unidades y la tienda las asigna a sabores reales.

/**
 * Reparte `total` unidades lo más parejo posible, sin pasar el máximo de cada sabor. Empieza por los sabores con más
 * unidades disponibles para no agotar los que tienen poco. Devuelve `[{ flavor, qty }]`, o `[]` si no caben.
 */
export function repartirSurtido(disponibles, total) {
  const filas = disponibles.filter((d) => d.max > 0).map((d) => ({ ...d, qty: 0 }));
  const capacidad = filas.reduce((n, f) => n + f.max, 0);
  if (!Number.isInteger(total) || total <= 0 || total > capacidad) return [];
  filas.sort((a, b) => b.max - a.max);
  let restantes = total;
  while (restantes > 0) {
    for (const fila of filas) {
      if (restantes === 0) break;
      if (fila.qty < fila.max) {
        fila.qty += 1;
        restantes -= 1;
      }
    }
  }
  return filas.filter((f) => f.qty > 0).map(({ flavor, qty }) => ({ flavor, qty }));
}
