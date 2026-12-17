// Enlaces viejos de la tienda de una sola página (/#producto-mo, /#carrito…): el fragmento no llega al
// servidor, así que se redirige aquí, antes de pintar el inicio. Script clásico y mínimo, sin módulos.
(function () {
  var hash = location.hash;
  var m = /^#(producto|compra5)-([a-z0-9_-]{1,48})$/.exec(hash);
  var destino = m
    ? m[1] === 'producto'
      ? '/producto/' + m[2]
      : '/mayoristas#compra5-' + m[2]
    : {
        '#catalogo': '/catalogo',
        '#promociones': '/mayoristas',
        '#carrito': '/pedido',
        '#checkout': '/pedido',
        '#privacidad': '/privacidad',
      }[hash];
  if (destino) location.replace(destino);
})();
