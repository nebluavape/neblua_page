// Producto del hero del inicio (DESIGN.md §9 "Ficha destacada", §12.1): elección del destacado, ficha, foto (con
// fundido si cambia respecto al HTML) y "Agregar" con selector de sabor y vuelo al carrito.
// La foto del producto por defecto viene en el HTML (LCP); aquí solo se cambia si el destacado real es otro.
import { BY_ID, rutaProducto } from './catalogo.js';
import { agregarItem, stockOf } from './carrito.js';
import { conStock, disponible } from './disponibilidad.js';
import { referenciasDisponibles } from './hero-referencias.js';
import { agregarConVuelo } from './panel-carrito.js';
import { movimiento, toast } from './movimiento.js';
import { visualProducto } from './productos-visual.js';
import { $, $$, formatCOP } from './ui.js';
import { nombreProducto, puffsCorto } from '../comun/formato.js';

const HEX = /^#[0-9a-fA-F]{6}$/;
// "Quedan N" solo con stock real bajo (DESIGN.md §9).
const STOCK_BAJO = 3;

/** Referencias del hero con stock y destacados: los siguientes con stock, sin repetir el primero del hero. */
export function elegirDestacados(productos, { cuantos = 4, hayStock = conStock } = {}) {
  const referencias = referenciasDisponibles(productos, hayStock);
  const disponibles = (productos ?? []).filter(hayStock);
  return { referencias, destacados: disponibles.filter((p) => p !== referencias[0]).slice(0, cuantos) };
}

// ---------------------------------------------------------------------------------------------------------------
// DOM del hero

const dom = {
  hero: $('.escaparate'),
  dispositivo: $('.escaparate .dispositivo'),
  foto: $('#heroFoto'),
  marca: $('#heroMarca'),
  nombre: $('#heroNombre'),
  precio: $('#heroPrecio'),
  agregar: $('#heroAgregar'),
  selector: $('#selectorSabor'),
  selectorProducto: $('#selectorSaborProducto'),
  selectorChips: $('#selectorSaborChips'),
  selectorAgregar: $('#selectorSaborAgregar'),
};

// Producto mostrado, si se puede agregar y la foto visible (origen del vuelo).
const estado = { p: null, foto: dom.foto, sabor: null };
let avisarListo;
const listo = new Promise((r) => (avisarListo = r));

/** Foto visible del hero (la del HTML o la que entró con el fundido). */
export const fotoHero = () => estado.foto;

// Ruta (sin origen) de una URL de imagen, para comparar la foto actual con la nueva.
const ruta = (src) => {
  try {
    return new URL(src, location.href).pathname;
  } catch {
    return '';
  }
};

// Deja lista la foto nueva sobre la segunda <img>. Devuelve { actual, otra }, {} si ya es esa foto, o null si no cargó.
async function prepararFoto(src, alt) {
  const actual = estado.foto;
  if (!src || ruta(actual.currentSrc || actual.src) === ruta(src)) {
    actual.alt = alt;
    return {};
  }
  let otra = actual === dom.foto ? $('.escaparate-foto-otra', dom.dispositivo) : dom.foto;
  if (!otra) {
    otra = document.createElement('img');
    otra.className = 'escaparate-foto escaparate-foto-otra';
    otra.width = 900;
    otra.height = 900;
    otra.decoding = 'async';
    otra.draggable = false;
    dom.dispositivo.append(otra);
  }
  otra.src = src;
  try {
    await otra.decode();
  } catch {
    return null;
  }
  otra.alt = alt;
  otra.removeAttribute('aria-hidden');
  actual.alt = '';
  actual.setAttribute('aria-hidden', 'true');
  estado.foto = otra;
  return { actual, otra };
}

// Datos de la ficha, enlace y color de un producto. Sin anuncios a lectores de pantalla (no hay aria-live).
function pintarFicha(p) {
  const n = nombreProducto(p.brand, p.model);
  const visual = visualProducto(p);
  estado.p = p;
  dom.hero.dataset.producto = p.id;
  delete dom.hero.dataset.estado;
  const puffs = puffsCorto(p.puffs);
  dom.marca.textContent = [n.marca, puffs && puffs + ' puffs'].filter(Boolean).join(' · ');
  const enlace = $('a', dom.nombre);
  enlace.textContent = n.modelo || n.completo;
  enlace.href = rutaProducto(p);
  const unidad = document.createElement('span');
  unidad.textContent = 'c/u';
  dom.precio.replaceChildren(formatCOP(p.price) + ' ', unidad);
  dom.agregar.hidden = false;
  dom.agregar.setAttribute('aria-label', 'Agregar ' + n.completo + ' al carrito');
  if (HEX.test(visual.glow)) dom.hero.style.setProperty('--glow', visual.glow);
}

/** Primer producto del hero: fundido solo si la foto real no es la del HTML. */
export async function mostrarProductoHero(p) {
  if (!dom.hero || !p) return;
  pintarFicha(p);
  avisarListo();
  const n = nombreProducto(p.brand, p.model);
  const fotos = await prepararFoto(visualProducto(p).foto || p.photo, 'Vapeador ' + n.completo);
  if (!fotos?.otra) return;
  const m = await movimiento();
  await m.cruzar(fotos.actual, fotos.otra);
}

/** Cambio de la rotación: foto, ficha, enlace, botón y color cambian juntos. Si la foto no carga, no cambia nada. */
export async function cambiarProductoHero(p) {
  const n = nombreProducto(p.brand, p.model);
  const fotos = await prepararFoto(visualProducto(p).foto || p.photo, 'Vapeador ' + n.completo);
  if (fotos === null) return;
  const m = await movimiento();
  await m.cambioHero({
    sale: fotos.actual,
    entra: fotos.otra,
    color: $('.neblina-glow', dom.hero),
    velo: $('.hero-velo', dom.hero),
    texto: $$('#heroFicha > *'),
    aplicar: () => pintarFicha(p),
  });
}

/** Producto que muestra el hero ahora. */
export const productoHero = () => estado.p;

/** Sin referencias disponibles: composición de marca, sin producto y sin "Agotado". */
export function mostrarMarcaHero() {
  if (!dom.hero) return;
  dom.hero.dataset.estado = 'marca';
  dom.hero.style.setProperty('--glow', 'var(--hielo)');
  estado.p = null;
  avisarListo();
}

/** El catálogo no cargó: la ficha queda con el nombre del HTML y sin "Agregar" (no hay precio ni stock). */
export function heroSinCatalogo() {
  if (!dom.hero) return;
  dom.agregar.hidden = true;
  estado.p = null;
}

// ---------------------------------------------------------------------------------------------------------------
// Agregar (directo con un sabor disponible; con varios, selector de sabor en un <dialog class="modal">)

function agregar(p, sabor) {
  let motivo = '';
  agregarConVuelo(estado.foto, () => {
    const r = agregarItem({ id: p.id, flavor: sabor, qty: 1 });
    motivo = r.motivo ?? '';
    return r.agregado > 0;
  });
  if (motivo) toast(motivo, { tipo: 'error' });
}

function chipSabor(p, sabor) {
  const chip = document.createElement('button');
  chip.type = 'button';
  chip.className = 'chip';
  chip.dataset.sabor = sabor;
  const agotado = !disponible(p, sabor);
  const stock = stockOf(p.id, sabor);
  chip.setAttribute('aria-pressed', 'false');
  chip.setAttribute('aria-disabled', String(agotado));
  const nombre = document.createElement('span');
  nombre.textContent = sabor;
  chip.append(nombre);
  const nota = agotado ? 'Agotado' : stock !== undefined && stock <= STOCK_BAJO ? 'Quedan ' + stock : '';
  if (nota) {
    const span = document.createElement('span');
    span.className = 'chip-nota';
    span.textContent = nota;
    chip.append(span);
  }
  return chip;
}

function marcarSabor(sabor) {
  estado.sabor = sabor;
  for (const chip of $$('.chip', dom.selectorChips))
    chip.setAttribute('aria-pressed', String(chip.dataset.sabor === sabor));
  dom.selectorAgregar.disabled = !sabor;
}

async function abrirSelector(p, sabores) {
  dom.selectorProducto.textContent = nombreProducto(p.brand, p.model).completo + ' · ' + formatCOP(p.price);
  dom.selectorChips.replaceChildren(...p.flavors.map((s) => chipSabor(p, s)));
  marcarSabor(sabores[0]);
  const m = await movimiento();
  await m.abrirModal(dom.selector);
}

async function cerrarSelector() {
  const m = await movimiento();
  await m.cerrarModal(dom.selector);
}

/** Conecta "Agregar" del hero y el selector de sabor. */
export function conectarHero() {
  if (!dom.agregar) return;
  dom.agregar.addEventListener('click', async () => {
    await listo;
    const p = estado.p && BY_ID[estado.p.id];
    if (!p) return;
    const sabores = p.flavors.filter((s) => disponible(p, s));
    if (!sabores.length) {
      toast('Producto agotado por ahora.', { tipo: 'error' });
      return;
    }
    if (sabores.length === 1) agregar(p, sabores[0]);
    else abrirSelector(p, sabores);
  });
  dom.selectorChips?.addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (chip && chip.getAttribute('aria-disabled') !== 'true') marcarSabor(chip.dataset.sabor);
  });
  dom.selectorAgregar?.addEventListener('click', async () => {
    const p = estado.p,
      sabor = estado.sabor;
    if (!p || !sabor) return;
    await cerrarSelector();
    agregar(p, sabor);
  });
  for (const boton of $$('[data-cerrar-selector]')) boton.addEventListener('click', cerrarSelector);
}
