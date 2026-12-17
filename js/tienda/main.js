// Arranque común de las páginas de la tienda: cabecera, panel del carrito y su contador, búsqueda, verificación de
// edad, datos públicos (stock y WhatsApp) y catálogo. Cada página tiene su entrada en js/tienda/paginas/ y le pasa a
// iniciarTienda() solo lo suyo (tarjetas, checkout…), así ninguna página carga módulos que no usa.
import { fetchCatalog } from './catalogo.js';
import { loadCart, saveCart, renderCart, setCartQty, removeCartRow, removeBulkGroup } from './carrito.js';
import { $, openSearch, closeSearch, searchProducts, initAgeGate } from './ui.js';
import { cargarPublico } from './publico.js';
import { iniciarCabecera, iniciarPanelCarrito } from './panel-carrito.js';

function conectarEventos() {
  document.addEventListener('click', (e) => {
    const cartStep = e.target.closest('[data-cart-step]');
    if (cartStep) {
      e.preventDefault();
      setCartQty(Number(cartStep.dataset.index), Number(cartStep.dataset.cartStep));
      return;
    }
    const remove = e.target.closest('[data-remove]');
    if (remove) {
      e.preventDefault();
      removeCartRow(Number(remove.dataset.remove));
      return;
    }
    const removeBulk = e.target.closest('[data-remove-bulk]');
    if (removeBulk) {
      e.preventDefault();
      removeBulkGroup(removeBulk.dataset.removeBulk);
      return;
    }
    if (e.target.closest('.search-link')) closeSearch();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeSearch();
  });
  $('#desktopSearch')?.addEventListener('click', openSearch);
  $('#closeSearch')?.addEventListener('click', closeSearch);
  // Clic en el fondo oscuro (fuera de la caja) cierra la búsqueda.
  $('#searchbox')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeSearch();
  });
  $('#searchInput')?.addEventListener('input', (e) => searchProducts(e.target.value));
}

/**
 * Arranca la página. Todas las funciones de `pagina` son opcionales:
 * - conectar(): eventos propios; corre al inicio, antes del primer renderCart().
 * - alCargarPublico(datos): con los datos públicos de /orders cargados (stock ya publicado).
 * - pintar(): con el catálogo cargado, antes de cargar el carrito guardado.
 * - listo(): con el catálogo y el carrito cargados (stock en las tarjetas).
 * - alFallar(): el catálogo no cargó.
 * Devuelve una promesa que se resuelve con true si el catálogo cargó.
 */
export function iniciarTienda(pagina = {}) {
  iniciarCabecera();
  iniciarPanelCarrito();
  conectarEventos();
  pagina.conectar?.();
  // El seguimiento web se eliminó (§6 regla 2): se borra la referencia guardada por la V30.
  try {
    localStorage.removeItem('neblua-last-order');
  } catch {}
  initAgeGate();
  // Un fallo al pintar los datos públicos no rompe la página (antes lo absorbía el try de loadOrderPublic).
  cargarPublico()
    .then((datos) => datos && pagina.alCargarPublico?.(datos))
    .catch(() => {});
  // La tienda se pinta solo desde site-config; si falla no hay datos de respaldo.
  // Si el catálogo no carga, el carrito guardado no se toca para no perder ítems.
  return fetchCatalog().then((ok) => {
    if (!ok) {
      pagina.alFallar?.();
      renderCart();
      return false;
    }
    pagina.pintar?.();
    loadCart();
    saveCart();
    renderCart();
    pagina.listo?.();
    // Las tarjetas existen solo desde ahora: un ancla (#compra5-mo en /mayoristas) se resuelve aquí.
    const target = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
    if (target) target.scrollIntoView({ behavior: 'instant' });
    return true;
  });
}
