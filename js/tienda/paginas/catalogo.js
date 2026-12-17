// Entrada de la página catalogo (DESIGN.md §12.2): rejilla de tarjetas con filtros por marca y puffs, buscador en vivo
// y reordenamiento con Flip. El estado vive en la URL (?marca=&puffs=&q=). Las tarjetas se crean una sola vez; filtrar
// solo oculta o muestra, y reordenarConFlip anima el cambio (corte directo con movimiento reducido o sin motion.js).
import { iniciarTienda } from '../main.js';
import { catalog } from '../catalogo.js';
import { filtrarCatalogo, marcasDe, normalizar, RANGOS_PUFFS } from '../filtros.js';
import { actualizarDisponibilidad, tarjetaProducto } from '../tarjeta.js';
import { movimiento } from '../movimiento.js';
import { prepararTransicionFoto } from '../transicion-foto.js';
import { icono } from '../iconos.js';
import { $ } from '../ui.js';

const ESPERA_BUSQUEDA_MS = 120;
const filtro = { marca: '', puffs: '', q: '' };
let tarjetas = []; // [{ producto, el }] en el orden del catálogo
let primerPintado = true;

const rejilla = () => $('#catalogo-rejilla');
const estado = () => $('#catalogo-estado');

// ------------------------------------------------------------------ URL
function leerUrl(marcas) {
  const params = new URLSearchParams(location.search);
  const marca = normalizar(params.get('marca'));
  filtro.marca = marcas.find((m) => normalizar(m) === marca) ?? '';
  const puffs = params.get('puffs') ?? '';
  filtro.puffs = RANGOS_PUFFS.some((r) => r.id === puffs) ? puffs : '';
  filtro.q = (params.get('q') ?? '').slice(0, 60);
}
function escribirUrl() {
  const params = new URLSearchParams();
  if (filtro.marca) params.set('marca', filtro.marca);
  if (filtro.puffs) params.set('puffs', filtro.puffs);
  if (filtro.q.trim()) params.set('q', filtro.q.trim());
  const texto = params.toString().replace(/\+/g, '%20');
  history.replaceState(history.state, '', location.pathname + (texto ? '?' + texto : '') + location.hash);
}

// ------------------------------------------------------------------ Controles
function chip(texto, activo, alPulsar) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'chip';
  b.textContent = texto;
  b.setAttribute('aria-pressed', String(activo));
  b.addEventListener('click', alPulsar);
  return b;
}
function pintarChips() {
  const marcas = marcasDe(catalog);
  const cajaMarca = $('#catalogo-chips-marca'),
    cajaPuffs = $('#catalogo-chips-puffs');
  cajaMarca.replaceChildren(
    chip('Todas', !filtro.marca, () => cambiar({ marca: '' })),
    ...marcas.map((m) => chip(m, filtro.marca === m, () => cambiar({ marca: m }))),
  );
  cajaPuffs.replaceChildren(
    chip('Todos', !filtro.puffs, () => cambiar({ puffs: '' })),
    ...RANGOS_PUFFS.map((r) => chip(r.texto, filtro.puffs === r.id, () => cambiar({ puffs: r.id }))),
  );
}
function sincronizarControles() {
  for (const caja of [$('#catalogo-chips-marca'), $('#catalogo-chips-puffs')]) {
    const [todas, ...resto] = caja.children;
    const valor = caja.id.endsWith('marca') ? filtro.marca : filtro.puffs;
    todas.setAttribute('aria-pressed', String(!valor));
    const claves = caja.id.endsWith('marca') ? marcasDe(catalog) : RANGOS_PUFFS.map((r) => r.id);
    resto.forEach((c, i) => c.setAttribute('aria-pressed', String(claves[i] === valor)));
  }
  const buscar = $('#catalogo-buscar');
  if (buscar.value !== filtro.q) buscar.value = filtro.q;
  $('#catalogo-limpiar').hidden = !(filtro.marca || filtro.puffs || filtro.q.trim());
}

// ------------------------------------------------------------------ Resultado
function textoContador(n) {
  return n === 1 ? '1 referencia' : `${n} referencias`;
}
function mostrarSinResultados(visible) {
  const caja = estado();
  if (!visible) return caja.replaceChildren();
  const aviso = document.createElement('div');
  aviso.className = 'aviso catalogo-aviso';
  aviso.dataset.tipo = 'aviso';
  const texto = document.createElement('div');
  const p = document.createElement('p');
  p.textContent = 'No hay referencias con ese filtro.';
  texto.append(p);
  const ver = document.createElement('button');
  ver.type = 'button';
  ver.className = 'boton boton-secundario';
  ver.textContent = 'Ver todo';
  ver.addEventListener('click', limpiar);
  aviso.append(icono('alerta'), texto, ver);
  caja.replaceChildren(aviso);
}
function aplicarVisibilidad(visibles) {
  for (const { producto, el } of tarjetas) {
    const mostrar = visibles.has(producto.id);
    el.hidden = !mostrar;
    // Restos de un Flip anterior (autoAlpha de las tarjetas que salieron): al volver a mostrarse parten limpias.
    if (mostrar) {
      el.style.removeProperty('opacity');
      el.style.removeProperty('visibility');
    }
  }
}
async function pintarResultado({ animar }) {
  const visibles = new Set(filtrarCatalogo(catalog, filtro).map((p) => p.id));
  $('#catalogo-contador').textContent = textoContador(visibles.size);
  mostrarSinResultados(visibles.size === 0);
  sincronizarControles();
  const cambio = () => aplicarVisibilidad(visibles);
  if (!animar) return cambio();
  const m = await movimiento();
  await m.reordenarConFlip(
    tarjetas.map((t) => t.el),
    cambio,
  );
}

function cambiar(parcial) {
  Object.assign(filtro, parcial);
  escribirUrl();
  return pintarResultado({ animar: true });
}
function limpiar() {
  filtro.marca = filtro.puffs = filtro.q = '';
  escribirUrl();
  return pintarResultado({ animar: true });
}

// ------------------------------------------------------------------ Ciclo de la página
function pintar() {
  const caja = rejilla();
  tarjetas = catalog.map((producto) => ({ producto, el: tarjetaProducto(producto) }));
  caja.replaceChildren(...tarjetas.map((t) => t.el));
  caja.removeAttribute('aria-busy');
  leerUrl(marcasDe(catalog));
  pintarChips();
  $('#catalogo-filtros').dataset.listo = 'true';
  const buscar = $('#catalogo-buscar');
  buscar.disabled = false;
  buscar.value = filtro.q;
  let espera;
  buscar.addEventListener('input', () => {
    clearTimeout(espera);
    espera = setTimeout(() => cambiar({ q: buscar.value }), ESPERA_BUSQUEDA_MS);
  });
  $('#catalogo-filtros').addEventListener('submit', (e) => e.preventDefault());
  $('#catalogo-limpiar').addEventListener('click', limpiar);
  // El primer pintado no se anima: nada aparece deslizándose al cargar.
  pintarResultado({ animar: !primerPintado });
  primerPintado = false;
}

function alFallar() {
  const caja = rejilla();
  caja.replaceChildren();
  caja.removeAttribute('aria-busy');
  $('#catalogo-contador').textContent = '';
  $('#catalogo-filtros').hidden = true;
  const aviso = document.createElement('div');
  aviso.className = 'aviso catalogo-aviso';
  aviso.dataset.tipo = 'error';
  aviso.setAttribute('role', 'alert');
  const texto = document.createElement('div');
  const p = document.createElement('p');
  p.textContent = 'No pudimos cargar el catálogo. Revisa tu conexión e inténtalo de nuevo.';
  texto.append(p);
  const reintentar = document.createElement('button');
  reintentar.type = 'button';
  reintentar.className = 'boton boton-secundario';
  reintentar.textContent = 'Reintentar';
  // Recargar vuelve a pedir el catálogo y deja el carrito guardado como estaba; los filtros siguen en la URL.
  reintentar.addEventListener('click', () => {
    reintentar.setAttribute('aria-busy', 'true');
    location.reload();
  });
  aviso.append(icono('alerta'), texto, reintentar);
  estado().replaceChildren(aviso);
}

iniciarTienda({
  pintar,
  alCargarPublico: () => {
    for (const { producto, el } of tarjetas) actualizarDisponibilidad(el, producto);
  },
  alFallar,
});

// La foto de la tarjeta en la que se hizo clic viaja a /producto/<slug> (View Transitions, DESIGN.md §6.7).
prepararTransicionFoto();
