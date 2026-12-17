// Fila de marcas del inicio (DESIGN.md §12.1): nombres reales de las marcas del catálogo normal, en su orden, como
// enlaces tipográficos a /catalogo?marca=<marca> (sin logos). Se construye con createElement/textContent.
import { catalog } from './catalogo.js';
import { marcasDe } from './filtros.js';
import { visualProducto } from './productos-visual.js';

/** Ruta del catálogo filtrado por una marca: /catalogo?marca=LOST%20MARY. */
export const rutaMarca = (marca) => '/catalogo?marca=' + encodeURIComponent(marca);

export function pintarMarcas(lista = document.getElementById('marcasLista')) {
  if (!lista) return;
  lista.replaceChildren(
    ...marcasDe(catalog).map((marca) => {
      const productos = catalog.filter((p) => p.brand === marca);
      const item = document.createElement('li');
      const enlace = document.createElement('a');
      enlace.className = 'marca-enlace';
      enlace.href = rutaMarca(marca);
      const foto = document.createElement('img');
      foto.className = 'marca-foto';
      foto.src = visualProducto(productos[0]).foto;
      foto.width = 64;
      foto.height = 64;
      foto.loading = 'lazy';
      foto.decoding = 'async';
      foto.alt = '';
      const texto = document.createElement('span');
      const nombre = document.createElement('span');
      nombre.className = 'marca-nombre';
      nombre.textContent = marca;
      const detalle = document.createElement('span');
      detalle.className = 'marca-detalle';
      detalle.textContent = productos.length === 1 ? '1 referencia' : productos.length + ' referencias';
      texto.append(nombre, detalle);
      enlace.append(foto, texto);
      item.append(enlace);
      return item;
    }),
  );
}
