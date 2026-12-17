// Cabecera (íconos, enlace de la página actual, borde con scroll, menú móvil), panel / hoja del carrito y vuelo al
// carrito (Fase 2, TASK-004; DESIGN.md §9 y §12.7). Usa el estado y las reglas de js/tienda/carrito.js sin cambiarlas:
// los botones de las líneas llevan los mismos data-cart-step / data-remove / data-remove-bulk que conecta main.js.
// El movimiento sale solo de js/motion.js, cargado diferido por js/tienda/movimiento.js; sin GSAP todo funciona
// igual, sin animar.
import { icono } from './iconos.js';
import { visualProducto } from './productos-visual.js';
import { nombreProducto } from '../comun/formato.js';
import { wholesaleMeta, MAX_PER_FLAVOR } from './catalogo.js';
import { cart, cartPrice, cartTotal, qtyInCart, setCart, saveCart, renderCart } from './carrito.js';
import { $, $$, formatCOP } from './ui.js';
import { movimiento, precargarMovimiento } from './movimiento.js';

const ESCRITORIO = '(min-width: 768px)';
// Arrastre de la hoja: se cierra si baja ≥ 30 % de su alto o si se suelta rápido hacia abajo (px/ms).
const UMBRAL_ARRASTRE = 0.3;
const VELOCIDAD_CIERRE = 0.5;
// Duración de la vuelta de la hoja a su sitio (igual que la transición CSS de .panel-carrito-volviendo) + margen.
const VUELTA_MS = 350;

const esEscritorio = () => globalThis.matchMedia?.(ESCRITORIO).matches ?? true;

const unidadesEnCarrito = () => cart.reduce((n, c) => n + c.qty, 0);

// Elemento con clase y texto (los datos del servidor solo se pintan con textContent).
function el(etiqueta, clase, texto) {
  const nodo = document.createElement(etiqueta);
  if (clase) nodo.className = clase;
  if (texto !== undefined) nodo.textContent = String(texto);
  return nodo;
}

/** Reemplaza cada `[data-icono="nombre"]` de `raiz` por el <svg> de js/tienda/iconos.js. */
export function pintarIconos(raiz = document) {
  for (const marcador of $$('[data-icono]', raiz)) marcador.replaceWith(icono(marcador.dataset.icono));
}

// ---------------------------------------------------------------------------------------------------------------
// Cabecera

// aria-current="page" en el enlace de la página actual (/catalogo, /mayoristas). /producto/* y / no marcan ninguno.
function marcarRutaActual() {
  const ruta = location.pathname.replace(/\/+$/, '') || '/';
  for (const enlace of $$('[data-ruta]')) {
    if (enlace.dataset.ruta === ruta) enlace.setAttribute('aria-current', 'page');
    else enlace.removeAttribute('aria-current');
  }
}

// Borde inferior de la cabecera solo cuando hay scroll (clase, sin animar).
function bordeConScroll() {
  const cabecera = $('[data-cabecera]');
  if (!cabecera) return;
  const revisar = () => cabecera.classList.toggle('cabecera-con-scroll', window.scrollY > 0);
  window.addEventListener('scroll', revisar, { passive: true });
  revisar();
}

// Menú móvil: <dialog class="modal"> con la nav; Esc lo cierra (abrirModal) y el foco vuelve al botón "Menú".
function conectarMenu() {
  const menu = $('#menuMovil'),
    abrir = $('#abrirMenu');
  if (!menu || !abrir) return;
  const cerrar = () => movimiento().then((m) => m.cerrarModal(menu));
  abrir.addEventListener('click', () => movimiento().then((m) => m.abrirModal(menu)));
  menu.addEventListener('click', (e) => {
    // Botón cerrar, un enlace (el ancla /#como-comprar puede ser de la misma página) o un clic fuera de la caja.
    if (e.target === menu || e.target.closest('[data-cerrar-menu], a')) cerrar();
  });
  // Si la ventana pasa a escritorio con el menú abierto, la nav ya está en la cabecera.
  globalThis.matchMedia?.(ESCRITORIO).addEventListener?.('change', (e) => {
    if (e.matches && menu.open) cerrar();
  });
}

/** Íconos, enlace actual, borde con scroll y menú móvil de la cabecera. */
export function iniciarCabecera() {
  pintarIconos(document);
  marcarRutaActual();
  bordeConScroll();
  conectarMenu();
}

// ---------------------------------------------------------------------------------------------------------------
// Panel del carrito

let panel = null;
let caja = null;
let botonCarrito = null;
let disparador = null;
let cerrando = false;
let abriendo = false;
// Tras un arrastre, el clic que sigue al soltar no debe cerrar el panel por "clic en el fondo".
let ignorarClic = false;
let arrastrando = false;

// Contador de la cabecera: el texto siempre es el número (también "0"); en 0 se oculta a la vista.
function pintarContador(unidades) {
  const contador = $('[data-prueba="contador-carrito"]');
  if (contador) {
    contador.textContent = String(unidades);
    contador.toggleAttribute('data-vacio', unidades === 0);
  }
  botonCarrito?.setAttribute(
    'aria-label',
    unidades ? `Abrir carrito (${unidades} ${unidades === 1 ? 'unidad' : 'unidades'})` : 'Abrir carrito',
  );
}

// Clave estable del control enfocado (sobrevive a volver a pintar las líneas, aunque cambien los índices).
const claveFoco = (c, tipo) => JSON.stringify([c.id, c.flavor, c.mode, tipo]);

function botonPaso(c, index, paso, nombre, deshabilitado) {
  const boton = el('button', 'stepper-boton');
  boton.type = 'button';
  boton.dataset.cartStep = String(paso);
  boton.dataset.index = String(index);
  boton.dataset.foco = claveFoco(c, paso > 0 ? 'mas' : 'menos');
  boton.setAttribute('aria-label', (paso > 0 ? 'Sumar una unidad de ' : 'Restar una unidad de ') + nombre);
  boton.disabled = deshabilitado;
  boton.append(icono(paso > 0 ? 'mas' : 'menos'));
  return boton;
}

function botonQuitar(texto, etiqueta, datos, foco) {
  const boton = el('button', 'enlace boton-enlace', texto);
  boton.type = 'button';
  boton.setAttribute('aria-label', etiqueta);
  Object.assign(boton.dataset, datos, { foco });
  return boton;
}

// Foto con la luz del producto, común a las líneas del carrito.
function fotoLinea(item, p) {
  const visual = visualProducto(p);
  if (/^#[0-9a-f]{3,8}$/i.test(visual.glow)) item.style.setProperty('--glow', visual.glow);
  const foto = el('img', 'linea-carrito-foto');
  foto.src = visual.foto || p.photo || p.photoBox || '';
  foto.alt = '';
  foto.width = 64;
  foto.height = 64;
  foto.loading = 'lazy';
  foto.decoding = 'async';
  return foto;
}

// Línea del catálogo normal: stepper (las reglas las aplica carrito.js) y quitar.
function linea(c, index) {
  const p = wholesaleMeta(c);
  if (!p) return null;
  const nombre = nombreProducto(p.brand, p.model);
  const etiqueta = nombre.completo + ' · ' + c.flavor;
  const item = el('li', 'linea-carrito');
  item.dataset.prueba = 'linea-carrito';

  const foto = fotoLinea(item, p);

  const info = el('div', 'linea-carrito-info');
  info.append(
    el('p', 'linea-carrito-nombre', nombre.modelo),
    el('p', 'linea-carrito-detalle', c.flavor + ' · Catálogo'),
    el('p', 'linea-carrito-unidad', formatCOP(cartPrice(c)) + ' c/u'),
  );

  const subtotal = el('p', 'precio linea-carrito-subtotal', formatCOP(c.qty * cartPrice(c)));

  const enMaximo = qtyInCart(c.id, c.flavor) >= MAX_PER_FLAVOR;
  const stepper = el('div', 'stepper');
  stepper.setAttribute('role', 'group');
  stepper.setAttribute('aria-label', 'Cantidad de ' + etiqueta);
  const valor = el('output', 'stepper-valor', c.qty);
  valor.setAttribute('aria-live', 'polite');
  stepper.append(botonPaso(c, index, -1, etiqueta, false), valor, botonPaso(c, index, 1, etiqueta, enMaximo));

  const quitas = el('div', 'linea-carrito-quitas');
  quitas.append(botonQuitar('Eliminar', 'Eliminar ' + etiqueta, { remove: String(index) }, claveFoco(c, 'quitar')));

  const controles = el('div', 'linea-carrito-controles');
  controles.append(stepper, quitas);
  if (enMaximo) controles.append(el('p', 'stepper-limite', 'Máximo 10 por sabor, sumando Compra 5+.'));

  item.append(foto, info, subtotal, controles);
  return item;
}

// Compra 5+ se vende surtida: una sola línea por referencia, sin cambiar sabores ni unidades aquí.
function lineaSurtido(id) {
  const filas = cart.filter((c) => c.id === id && c.mode === 'bulk');
  const p = filas.length ? wholesaleMeta(filas[0]) : null;
  if (!p) return null;
  const nombre = nombreProducto(p.brand, p.model);
  const unidades = filas.reduce((n, c) => n + c.qty, 0);
  const item = el('li', 'linea-carrito');
  item.dataset.prueba = 'linea-carrito';
  const foto = fotoLinea(item, p);
  const info = el('div', 'linea-carrito-info');
  info.append(
    el('p', 'linea-carrito-nombre', nombre.modelo),
    el('p', 'linea-carrito-detalle', 'Surtido · Compra 5+'),
    el('p', 'linea-carrito-unidad', formatCOP(cartPrice(filas[0])) + ' c/u'),
  );
  const subtotal = el('p', 'precio linea-carrito-subtotal', formatCOP(unidades * cartPrice(filas[0])));
  const cantidad = el('p', 'linea-carrito-unidad');
  cantidad.append(el('output', '', unidades), ' unidades');
  const quitas = el('div', 'linea-carrito-quitas');
  quitas.append(
    botonQuitar(
      'Eliminar',
      'Eliminar el paquete Compra 5+ de ' + nombre.completo,
      { removeBulk: id },
      claveFoco({ id, flavor: 'surtido', mode: 'bulk' }, 'paquete'),
    ),
  );
  const controles = el('div', 'linea-carrito-controles');
  controles.append(cantidad, quitas);
  item.append(foto, info, subtotal, controles);
  return item;
}

// Devuelve el foco al mismo control tras volver a pintar; si ya no existe o quedó deshabilitado, a otro de la misma
// línea o al botón cerrar del panel.
function restaurarFoco(clave) {
  if (!clave || !panel?.open) return;
  const lista = $('[data-carrito-lineas]', panel);
  const controles = $$('[data-foco]', lista);
  const mismo = controles.find((b) => b.dataset.foco === clave && !b.disabled);
  if (mismo) return mismo.focus();
  const [id, flavor, mode] = JSON.parse(clave);
  const prefijo = JSON.stringify([id, flavor, mode]).slice(0, -1);
  const vecino = controles.find((b) => b.dataset.foco.startsWith(prefijo) && !b.disabled);
  (vecino ?? $('[data-cerrar-carrito]', panel))?.focus();
}

/** Vuelve a pintar el contador y el panel desde el estado de carrito.js. */
export function pintarCarrito() {
  const unidades = unidadesEnCarrito();
  pintarContador(unidades);
  if (!panel) return;
  const enfocado = document.activeElement;
  const clave = panel.contains(enfocado) ? enfocado?.dataset?.foco : undefined;

  $('[data-carrito-cuenta]', panel).textContent = String(unidades);
  $('[data-carrito-unidades]', panel).textContent = String(unidades);
  $('[data-carrito-total]', panel).textContent = formatCOP(cartTotal());

  const lista = $('[data-carrito-lineas]', panel);
  const surtidos = new Set();
  const lineas = cart.map((c, i) => {
    if (c.mode !== 'bulk') return linea(c, i);
    if (surtidos.has(c.id)) return null;
    surtidos.add(c.id);
    return lineaSurtido(c.id);
  });
  lista.replaceChildren(...lineas.filter(Boolean));
  const vacio = !cart.length;
  lista.hidden = vacio;
  $('[data-carrito-vacio]', panel).hidden = !vacio;
  $('[data-vaciar-carrito]', panel).hidden = vacio;
  const pedir = $('[data-hacer-pedido]', panel);
  if (vacio) pedir.setAttribute('aria-disabled', 'true');
  else pedir.removeAttribute('aria-disabled');
  if (clave) restaurarFoco(clave);
  else if (vacio && panel.open && !panel.contains(document.activeElement)) $('[data-cerrar-carrito]', panel)?.focus();
}

/** Abre el panel (escritorio) o la hoja (móvil). El foco vuelve al disparador (o al botón carrito) al cerrar. */
export async function abrirCarrito() {
  if (!panel || panel.open || abriendo) return;
  const activo = document.activeElement;
  disparador = activo instanceof HTMLElement && activo !== document.body ? activo : botonCarrito;
  abriendo = true;
  try {
    const m = await movimiento();
    $('[data-aviso-carrito]', panel).textContent = '';
    caja.style.translate = '';
    pintarCarrito();
    m.abrirPanel(panel);
  } finally {
    abriendo = false;
  }
}

/** Cierra el panel con su animación (o sin ella si no hay GSAP). */
export async function cerrarCarrito() {
  if (!panel?.open || cerrando) return;
  cerrando = true;
  panel.setAttribute('data-cerrando', '');
  try {
    const m = await movimiento();
    await m.cerrarPanel(panel);
  } finally {
    cerrando = false;
    // cerrarPanel cierra el diálogo; si algo lo impidió, se cierra aquí para no dejarlo a medias.
    if (panel.open) panel.close();
  }
}

// Al cerrarse por cualquier vía (botón, Esc, fondo, arrastre o el navegador): limpieza y foco de vuelta.
function alCerrar() {
  panel.removeAttribute('data-cerrando');
  delete panel.dataset.abierto;
  caja.classList.remove('panel-carrito-volviendo');
  caja.style.translate = '';
  const destino = disparador?.isConnected && disparador.checkVisibility?.() !== false ? disparador : botonCarrito;
  disparador = null;
  destino?.focus();
}

// Arrastre hacia abajo de la hoja (solo móvil) desde el asa y la cabecera de la hoja.
function conectarArrastre() {
  const zona = $('[data-arrastre]', panel);
  if (!zona) return;
  let gesto = null;
  zona.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || esEscritorio() || cerrando || e.target.closest('button, a')) return;
    gesto = { inicio: e.clientY, y: e.clientY, t: e.timeStamp, velocidad: 0, dy: 0 };
    arrastrando = true;
    zona.setPointerCapture?.(e.pointerId);
    caja.classList.remove('panel-carrito-volviendo');
  });
  zona.addEventListener('pointermove', (e) => {
    if (!gesto) return;
    const dt = e.timeStamp - gesto.t;
    if (dt > 0) gesto.velocidad = (e.clientY - gesto.y) / dt;
    gesto.y = e.clientY;
    gesto.t = e.timeStamp;
    gesto.dy = Math.max(0, e.clientY - gesto.inicio);
    caja.style.translate = `0 ${gesto.dy}px`;
  });
  const soltar = (e) => {
    if (!gesto) return;
    const { dy, velocidad } = gesto;
    gesto = null;
    arrastrando = false;
    if (dy > 4) {
      ignorarClic = true;
      setTimeout(() => (ignorarClic = false), 0);
    }
    const cierra = dy >= caja.offsetHeight * UMBRAL_ARRASTRE || (velocidad > VELOCIDAD_CIERRE && dy > 12);
    if (e.type !== 'pointercancel' && cierra) {
      cerrarCarrito();
      return;
    }
    volverASuSitio();
  };
  zona.addEventListener('pointerup', soltar);
  zona.addEventListener('pointercancel', soltar);
}

// Arrastre corto: la hoja vuelve a translate 0 con una transición CSS de `translate` (corte directo en reducido).
function volverASuSitio() {
  if (!caja.style.translate) return;
  if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    caja.style.translate = '';
    return;
  }
  caja.classList.add('panel-carrito-volviendo');
  caja.style.translate = '0px 0px';
  const limpiar = () => {
    clearTimeout(respaldo);
    caja.removeEventListener('transitionend', limpiar);
    caja.classList.remove('panel-carrito-volviendo');
    if (!arrastrando) caja.style.translate = '';
  };
  const respaldo = setTimeout(limpiar, VUELTA_MS);
  caja.addEventListener('transitionend', limpiar);
}

// "Vaciar carrito" pide confirmación en un <dialog class="modal"> (nunca el diálogo del navegador).
function conectarVaciar() {
  const dialogo = $('#confirmarVaciar');
  if (!dialogo) return;
  $('[data-vaciar-carrito]', panel).addEventListener('click', () => movimiento().then((m) => m.abrirModal(dialogo)));
  $('[data-cancelar-vaciar]', dialogo).addEventListener('click', () =>
    movimiento().then((m) => m.cerrarModal(dialogo)),
  );
  // Primero se vacía (no depende de la animación); después se cierra la confirmación, aunque cerrarModal falle.
  $('[data-confirmar-vaciar]', dialogo).addEventListener('click', async () => {
    setCart([]);
    saveCart();
    renderCart();
    try {
      await (await movimiento()).cerrarModal(dialogo);
    } catch {
      // Se cierra abajo sin animación.
    }
    if (dialogo.open) dialogo.close();
    $('[data-cerrar-carrito]', panel)?.focus();
  });
}

/** Conecta el botón carrito de la cabecera, el panel y su contador. Tolera páginas sin panel. */
export function iniciarPanelCarrito() {
  botonCarrito = $('[data-prueba="abrir-carrito"]');
  panel = $('#panelCarrito');
  document.addEventListener('carrito:cambio', pintarCarrito);
  if (!panel) {
    pintarCarrito();
    return;
  }
  caja = $('[data-panel-caja]', panel) ?? panel;
  pintarIconos(panel);
  botonCarrito?.addEventListener('click', abrirCarrito);
  $('[data-cerrar-carrito]', panel).addEventListener('click', cerrarCarrito);
  // Esc: se cierra con animación en vez del cierre seco del navegador.
  panel.addEventListener('cancel', (e) => {
    e.preventDefault();
    cerrarCarrito();
  });
  // Clic en el fondo: el <dialog> ocupa la pantalla y solo la caja tiene contenido.
  panel.addEventListener('click', (e) => {
    if (e.target === panel && !ignorarClic) cerrarCarrito();
  });
  panel.addEventListener('close', alCerrar);
  // Con el carrito vacío "Hacer pedido" se ve deshabilitado y no navega.
  $('[data-hacer-pedido]', panel).addEventListener('click', (e) => {
    if (e.currentTarget.getAttribute('aria-disabled') === 'true') e.preventDefault();
  });
  conectarArrastre();
  conectarVaciar();
  pintarCarrito();
  precargarMovimiento();
}

// ---------------------------------------------------------------------------------------------------------------
// Vuelo al carrito

/**
 * Agrega al carrito y, si agregó, hace volar la foto de origen hasta el botón del carrito (el contador rebota al
 * llegar; con movimiento reducido o sin GSAP no hay vuelo). Los errores del vuelo nunca impiden agregar. Si no
 * agregó, no vuela: el aviso del límite ya lo da carrito.js (agregarItem) o compra5.js.
 *
 * La firma difiere a propósito del spec (`(imgOrigen, item)`): la página pasa la función que agrega con la lógica
 * actual, por ejemplo `agregarConVuelo(img, () => addProduct(id))`.
 *
 * @param {HTMLImageElement | null | undefined} imgOrigen Foto de la tarjeta o del producto (punto de partida).
 * @param {() => boolean} agregar Agrega (`agregarItem` de carrito.js, `addBulkProduct` de compra5.js) y devuelve si agregó.
 * @returns {boolean} true si agregó.
 */
export function agregarConVuelo(imgOrigen, agregar) {
  const agrego = agregar() === true;
  if (agrego && imgOrigen) {
    try {
      const destino = botonCarrito ?? $('[data-prueba="abrir-carrito"]');
      movimiento()
        .then((m) => m.volarAlCarrito(imgOrigen, destino))
        .catch(() => {});
    } catch {
      // El vuelo es decorativo: el producto ya quedó en el carrito.
    }
  }
  return agrego;
}
