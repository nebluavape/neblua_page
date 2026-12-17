// Transición de la foto del producto entre páginas (DESIGN.md §6.7): la foto de la tarjeta en la que se hizo clic
// "viaja" a la foto principal de /producto/<slug> con View Transitions entre documentos.
//
// Salida (catálogo, inicio): prepararTransicionFoto() recuerda el enlace de tarjeta pulsado y, en `pageswap`, pone
// `view-transition-name: foto-<id>` SOLO en la foto de esa tarjeta y deja en sessionStorage { id, foto, ruta }.
// Llegada (producto): la página carga este módulo en <head> con blocking="render", así el listener de `pagereveal`
// existe antes del primer pintado. Como el producto se conoce solo tras cargar site-config, la foto principal ya está
// en el HTML inicial (#producto-foto, sin src): en `pagereveal` recibe la foto y el nombre guardados.
// Navegadores sin View Transitions: no hay `pageswap` ni `pagereveal` y la navegación es normal.

const CLAVE = 'neblua-transicion-foto';
export const nombreTransicion = (id) => 'foto-' + id;

function guardar(datos) {
  try {
    sessionStorage.setItem(CLAVE, JSON.stringify(datos));
  } catch {}
}
function leerYBorrar() {
  try {
    const datos = JSON.parse(sessionStorage.getItem(CLAVE) || 'null');
    sessionStorage.removeItem(CLAVE);
    return datos && typeof datos === 'object' ? datos : null;
  } catch {
    return null;
  }
}

/**
 * Prepara la salida desde una página con tarjetas (`article.tarjeta-producto[data-id]` con `img.tarjeta-producto-foto`
 * y `a.tarjeta-producto-enlace`). Devuelve una función que quita los listeners.
 */
export function prepararTransicionFoto(raiz = document) {
  let tarjeta = null;
  const alClic = (e) => {
    const enlace = e.target.closest?.('a.tarjeta-producto-enlace');
    tarjeta = enlace?.closest('.tarjeta-producto[data-id]') ?? null;
  };
  const limpiar = () => {
    for (const foto of raiz.querySelectorAll('.tarjeta-producto-foto')) foto.style.viewTransitionName = '';
  };
  const alSalir = (e) => {
    const destino = e.activation?.entry?.url;
    if (!e.viewTransition || !tarjeta || !destino) return;
    const foto = tarjeta.querySelector('img.tarjeta-producto-foto'),
      id = tarjeta.dataset.id;
    const ruta = new URL(destino).pathname;
    if (!foto || !/^[a-z0-9_-]{1,48}$/.test(id) || !ruta.startsWith('/producto/')) return;
    limpiar();
    foto.style.viewTransitionName = nombreTransicion(id);
    guardar({ id, foto: foto.currentSrc || foto.src, ruta });
  };
  // Al volver con el botón atrás (bfcache) la tarjeta no debe conservar el nombre.
  const alVolver = (e) => {
    if (e.persisted) limpiar();
    tarjeta = null;
  };
  raiz.addEventListener('click', alClic);
  window.addEventListener('pageswap', alSalir);
  window.addEventListener('pageshow', alVolver);
  return () => {
    raiz.removeEventListener('click', alClic);
    window.removeEventListener('pageswap', alSalir);
    window.removeEventListener('pageshow', alVolver);
  };
}

/** Llegada a la página de producto: da a `img` la foto y el nombre de la tarjeta pulsada antes del primer pintado. */
export function recibirTransicionFoto(img) {
  window.addEventListener(
    'pagereveal',
    (e) => {
      const datos = leerYBorrar();
      if (!e.viewTransition || !datos || datos.ruta !== location.pathname) return;
      if (!/^[a-z0-9_-]{1,48}$/.test(String(datos.id))) return;
      // Solo fotos del propio sitio (la URL viene de sessionStorage).
      try {
        const url = new URL(String(datos.foto), location.href);
        if (url.origin !== location.origin) return;
        if (!img.getAttribute('src')) img.src = url.pathname + url.search;
      } catch {
        return;
      }
      img.style.viewTransitionName = nombreTransicion(datos.id);
      img.dataset.transicionId = datos.id;
    },
    { once: true },
  );
}

// En la página de producto (tiene la foto marcada con data-foto-transicion) este módulo se carga en <head> con
// blocking="render": al ejecutarse el documento ya está analizado y el listener queda antes del primer pintado.
const fotoProducto = typeof document !== 'undefined' && document.querySelector('img[data-foto-transicion]');
if (fotoProducto) recibirTransicionFoto(fotoProducto);
