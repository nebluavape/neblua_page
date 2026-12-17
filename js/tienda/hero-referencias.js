// Referencias que rotan en el hero, en orden. Para cambiar la rotación basta editar esta lista (ids del catálogo).
export const REFERENCIAS_HERO = ['mo', 'os', 'eb', 'angel', 'bugatti'];

/** Productos a rotar: los de la lista, en su orden, que existan y tengan stock. */
export function referenciasDisponibles(productos, hayStock, ids = REFERENCIAS_HERO) {
  const porId = new Map((productos ?? []).map((p) => [p.id, p]));
  return ids.map((id) => porId.get(id)).filter((p) => p && hayStock(p));
}

/** Primera referencia con stock cuyo precio por mayor sea real y menor que el precio al detal, o null. */
export function referenciaCompra5(productos, precioMayor, hayStock) {
  return (
    (productos ?? []).find((p) => {
      const mayor = precioMayor(p);
      return Number.isFinite(mayor) && mayor > 0 && mayor < p.price && hayStock(p);
    }) ?? null
  );
}
