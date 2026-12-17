// Tarjetas de Compra 5+ (/mayoristas): precios propios (nunca copiados del catálogo normal). La persona elige solo
// las unidades de cada referencia, mínimo 5; la tienda las reparte entre sabores y respeta el máximo de 10 por sabor.
import { MAX_PER_FLAVOR, bulkIds, BULK_MIN, BULK_META, BY_ID } from './catalogo.js';
import { cart, qtyInCart, stockOf, saveCart, renderCart, avisarAgregado } from './carrito.js';
import { $, formatCOP } from './ui.js';
import { agregarConVuelo } from './panel-carrito.js';
import { icono } from './iconos.js';
import { repartirSurtido } from './reparto.js';
import { visualProducto } from './productos-visual.js';
import { nombreProducto, puffsTexto } from '../comun/formato.js';

function elemento(etiqueta, clase, texto = '') {
  const el = document.createElement(etiqueta);
  el.className = clase;
  el.textContent = texto;
  return el;
}

function renderBulk(template, p, primera = false) {
  const node = template.content.firstElementChild.cloneNode(true),
    id = p.id,
    nombre = nombreProducto(p.brand, p.model),
    normal = BY_ID[id];
  node.id = 'compra5-' + id;
  node.dataset.bulkId = id;
  node.dataset.cantidad = String(BULK_MIN);
  node.style.setProperty('--glow', visualProducto(p).glow);
  const img = $('.mayor-foto', node);
  img.alt = 'Caja de ' + nombre.completo;
  // La primera foto está en la primera pantalla y es el LCP: sin carga diferida y con prioridad alta.
  if (primera) {
    img.loading = 'eager';
    img.fetchPriority = 'high';
  }
  if (p.photo) img.src = p.photo;
  else img.removeAttribute('src');
  $('.mayor-marca', node).textContent = [nombre.marca, puffsTexto(p.puffs)].filter(Boolean).join(' · ');
  $('.mayor-nombre', node).textContent = nombre.modelo;
  $('.mayor-precio-valor', node).textContent = formatCOP(p.price);
  if (normal) {
    $('.mayor-precio-normal s', node).textContent = formatCOP(normal.price);
    $('.mayor-precio-normal', node).hidden = false;
  }
  const desc = $('.mayor-descripcion', node);
  desc.textContent = p.description;
  desc.hidden = !p.description;
  $('.stepper', node).setAttribute('aria-label', 'Unidades de ' + nombre.completo);
  const menos = $('[data-paso="-1"]', node),
    mas = $('[data-paso="1"]', node);
  menos.setAttribute('aria-label', 'Quitar una unidad de ' + nombre.completo);
  mas.setAttribute('aria-label', 'Agregar una unidad de ' + nombre.completo);
  menos.append(icono('menos'));
  mas.append(icono('mas'));
  $('[data-bulk-add]', node).dataset.bulkAdd = id;
  return node;
}

export function pintarCompra5() {
  const lista = $('#mayorLista'),
    plantilla = $('#tpl-compra5');
  if (!lista || !plantilla) return;
  if (!bulkIds.length) {
    lista.replaceChildren(elemento('p', 'mayor-vacio', 'Por ahora no hay referencias en Compra 5+.'));
    return;
  }
  lista.replaceChildren(...bulkIds.map((id, i) => renderBulk(plantilla, BULK_META[id], i === 0)));
}

export function errorCompra5() {
  const aviso = elemento('div', 'aviso');
  aviso.dataset.tipo = 'error';
  aviso.setAttribute('role', 'alert');
  const reintentar = elemento('button', 'boton boton-secundario', 'Reintentar');
  reintentar.type = 'button';
  reintentar.addEventListener('click', () => {
    reintentar.setAttribute('aria-busy', 'true');
    location.reload();
  });
  aviso.append(icono('alerta'), elemento('p', '', 'No pudimos cargar el catálogo.'), reintentar);
  $('#mayorLista')?.replaceChildren(aviso);
}

function bulkCard(id) {
  return $('#compra5-' + id);
}
// Unidades que todavía caben de un sabor: límite de 10 sumando el carrito, y stock público si ya se conoce.
function maximoSabor(id, sabor) {
  if (BULK_META[id]?.status === 'agotado') return 0;
  const enCarrito = qtyInCart(id, sabor),
    stock = stockOf(id, sabor),
    porLimite = MAX_PER_FLAVOR - enCarrito,
    porStock = stock === undefined ? porLimite : stock - enCarrito;
  return Math.max(0, Math.min(porLimite, porStock));
}
function disponiblesPorSabor(p) {
  return p.flavors.map((flavor) => ({ flavor, max: maximoSabor(p.id, flavor) }));
}
function syncBulkCard(id) {
  const card = bulkCard(id),
    p = BULK_META[id];
  if (!card || !p) return;
  const disponible = disponiblesPorSabor(p).reduce((n, d) => n + d.max, 0),
    soldOut = p.status === 'agotado' || disponible < BULK_MIN,
    qty = soldOut ? BULK_MIN : Math.min(disponible, Math.max(BULK_MIN, Number(card.dataset.cantidad) || BULK_MIN));
  card.dataset.cantidad = String(qty);
  card.dataset.agotado = String(soldOut);
  $('.mayor-agotado', card).hidden = !soldOut;
  $('.stepper-valor', card).textContent = String(qty);
  $('[data-paso="-1"]', card).disabled = soldOut || qty <= BULK_MIN;
  $('[data-paso="1"]', card).disabled = soldOut || qty >= disponible;
  $('.mayor-total', card).textContent = formatCOP(qty * p.price);
  $('.mayor-validacion', card).textContent = soldOut ? 'Producto agotado por ahora.' : '';
  const add = $('[data-bulk-add]', card);
  add.textContent = 'Agregar ' + qty + ' al carrito';
  add.disabled = soldOut;
}
function syncBulkCards() {
  for (const id of bulkIds) syncBulkCard(id);
}
function addBulkProduct(id) {
  const meta = BULK_META[id],
    card = bulkCard(id);
  if (!meta || !card || meta.status === 'agotado') return false;
  const qty = Number(card.dataset.cantidad) || 0,
    seleccion = qty >= BULK_MIN ? repartirSurtido(disponiblesPorSabor(meta), qty) : [];
  if (!seleccion.length) {
    $('.mayor-validacion', card).textContent = 'No hay unidades suficientes de esta referencia.';
    return false;
  }
  for (const row of seleccion) {
    const existing = cart.find((c) => c.id === id && c.flavor === row.flavor && c.mode === 'bulk');
    if (existing) existing.qty += row.qty;
    else cart.push({ id, flavor: row.flavor, qty: row.qty, mode: 'bulk' });
  }
  card.dataset.cantidad = String(BULK_MIN);
  saveCart();
  renderCart();
  syncBulkCard(id);
  avisarAgregado(meta, 'surtido');
  return true;
}

// Aplica el stock público y el estado "agotado" a las tarjetas de Compra 5+.
export function refrescarStockCompra5() {
  syncBulkCards();
}

/** Eventos de las tarjetas: unidades y agregar. Las tarjetas siguen al carrito. */
export function conectarCompra5() {
  document.addEventListener('carrito:cambio', syncBulkCards);
  document.addEventListener('click', (e) => {
    const paso = e.target.closest('.mayor-cantidad [data-paso]');
    if (paso) {
      e.preventDefault();
      const card = paso.closest('[data-bulk-id]');
      card.dataset.cantidad = String((Number(card.dataset.cantidad) || BULK_MIN) + Number(paso.dataset.paso));
      syncBulkCard(card.dataset.bulkId);
      return;
    }
    const bulkAdd = e.target.closest('[data-bulk-add]');
    if (bulkAdd) {
      e.preventDefault();
      const img = bulkAdd.closest('.mayor-tarjeta')?.querySelector('.mayor-foto');
      agregarConVuelo(img, () => addBulkProduct(bulkAdd.dataset.bulkAdd));
    }
  });
}
