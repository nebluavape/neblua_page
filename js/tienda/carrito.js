// Estado del carrito, persistencia y reglas (Compra 5+, límite por sabor). Común a todas las páginas: las tarjetas
// (tarjeta.js, compra5.js, la página de producto), el panel (panel-carrito.js) y el carrito de /pedido (pedido.js) escuchan el
// evento `carrito:cambio` que dispara renderCart().
import { BY_ID, MAX_PER_FLAVOR, bulkIds, BULK_MIN, BULK_META, wholesaleMeta } from './catalogo.js';
import { $ } from './ui.js';
import { toast } from './movimiento.js';
import { nombreProducto } from '../comun/formato.js';

export const KEY = 'neblua-carrito-v1';
const OLD_KEY = 'neblua-vape-v13-preview-cart'; // Clave de la V30; se migra a KEY y se borra.
export let cart = [];
export function setCart(next) {
  cart = next;
}
// Stock público del sabor: undefined si el inventario no cargó; un sabor sin registro cuenta como 0.
export function stockOf(id, flavor) {
  const inventory = window.nebluaStock;
  if (!inventory || typeof inventory !== 'object') return undefined;
  const n = inventory[JSON.stringify([id, flavor])];
  return Number.isFinite(n) ? n : 0;
}
export function loadCart() {
  try {
    let raw = localStorage.getItem(KEY);
    const migrating = raw === null && localStorage.getItem(OLD_KEY) !== null;
    if (migrating) raw = localStorage.getItem(OLD_KEY);
    const saved = JSON.parse(raw || '[]');

    if (!Array.isArray(saved)) return;
    const merged = new Map();
    for (const c of saved) {
      if (
        !c ||
        !(c.mode === 'bulk' ? BULK_META[c.id]?.flavors || [] : BY_ID[c.id]?.flavors || []).includes(c.flavor) ||
        !Number.isInteger(c.qty) ||
        c.qty <= 0
      )
        continue;
      const mode = c.mode === 'bulk' && BULK_META[c.id] ? 'bulk' : 'normal';
      const key = JSON.stringify([c.id, c.flavor, mode]);
      const otherMode = mode === 'bulk' ? 'normal' : 'bulk';
      const alreadyOther = merged.get(JSON.stringify([c.id, c.flavor, otherMode]));
      const alreadyThis = merged.get(key);
      const remaining = Math.max(0, MAX_PER_FLAVOR - (alreadyOther?.qty || 0) - (alreadyThis?.qty || 0));
      const qty = Math.min(c.qty, remaining);
      if (!qty) continue;
      if (alreadyThis) alreadyThis.qty += qty;
      else merged.set(key, { id: c.id, flavor: c.flavor, qty, mode });
    }
    cart = Array.from(merged.values());
    // A legacy or corrupted partial bulk selection cannot retain its discount.
    for (const id of bulkIds) {
      if (bulkQty(id) > 0 && bulkQty(id) < BULK_MIN) {
        for (const row of cart.filter((c) => c.id === id && c.mode === 'bulk')) {
          if (BY_ID[id]?.flavors.includes(row.flavor)) row.mode = 'normal';
          else row.qty = 0;
        }
      }
    }
    const compact = new Map();
    for (const c of cart) {
      const key = JSON.stringify([c.id, c.flavor, c.mode]);
      const found = compact.get(key);
      if (found) found.qty += c.qty;
      else compact.set(key, c);
    }
    cart = Array.from(compact.values()).filter((c) => c.qty > 0);
    if (migrating) {
      saveCart();
      localStorage.removeItem(OLD_KEY);
    }
  } catch (e) {
    cart = [];
  }
}
export function saveCart() {
  try {
    localStorage.setItem(KEY, JSON.stringify(cart));
  } catch (e) {}
}
export function qtyInCart(id, flavor) {
  return cart.reduce((n, c) => n + (c.id === id && c.flavor === flavor ? c.qty : 0), 0);
}
export function bulkQty(id) {
  return cart.reduce((n, c) => n + (c.id === id && c.mode === 'bulk' ? c.qty : 0), 0);
}
export function cartPrice(c) {
  return wholesaleMeta(c)?.price || 0;
}
export function cartTotal() {
  return cart.reduce((n, c) => n + c.qty * cartPrice(c), 0);
}
// Aviso de las reglas de Compra 5+ (nunca un diálogo del navegador): dentro del panel del carrito si está abierto
// (un toast quedaría debajo del <dialog> modal), en el carrito de /pedido si está en pantalla y si no, en un toast.
function bulkFeedback(message) {
  const el = $('dialog[open] [data-aviso-carrito]') || $('#bulkCartFeedback');
  if (el) {
    el.textContent = message;
    el.scrollIntoView({ block: 'nearest' });
    return;
  }
  toast(message, { tipo: 'error' });
}
export function setCartQty(index, delta) {
  const c = cart[index];
  if (!c) return;
  const next = c.qty + delta;
  if (delta > 0 && qtyInCart(c.id, c.flavor) >= MAX_PER_FLAVOR) {
    bulkFeedback('Máximo 10 unidades por sabor, sumando el catálogo y Compra 5+.');
    return;
  }
  if (c.mode === 'bulk' && bulkQty(c.id) - c.qty + Math.max(0, next) < BULK_MIN) {
    bulkFeedback(
      'Para mantener el precio Compra 5+, debes conservar mínimo 5 unidades de esta referencia. Puedes eliminar el paquete completo.',
    );
    return;
  }
  if (next <= 0) cart.splice(index, 1);
  else c.qty = Math.min(MAX_PER_FLAVOR, next);
  saveCart();
  renderCart();
}
export function removeCartRow(index) {
  const c = cart[index];
  if (!c) return;
  if (c.mode === 'bulk' && bulkQty(c.id) - c.qty < BULK_MIN) {
    bulkFeedback('No puedes dejar menos de 5 unidades en Compra 5+. Usa «Eliminar paquete 5+ completo» para quitarlo.');
    return;
  }
  cart.splice(index, 1);
  saveCart();
  renderCart();
}
export function removeBulkGroup(id) {
  cart = cart.filter((c) => !(c.id === id && c.mode === 'bulk'));
  saveCart();
  renderCart();
}
// Unidades que aún se pueden agregar de un sabor del catálogo normal: límite de 10 por sabor sumando catálogo y
// Compra 5+, y stock público (sin stock cargado solo cuenta el límite).
export function remainingFor(id, flavor) {
  const inCart = qtyInCart(id, flavor),
    stock = stockOf(id, flavor);
  return Math.max(0, Math.min(MAX_PER_FLAVOR - inCart, stock === undefined ? MAX_PER_FLAVOR : stock - inCart));
}
// Cantidad pedida llevada a un entero entre 1 y 10 (un valor inválido cuenta como 1).
export const limitarCantidad = (n) =>
  Math.min(MAX_PER_FLAVOR, Math.max(1, Number.isFinite(Number(n)) ? Math.floor(Number(n)) : 1));

/**
 * Agrega `qty` unidades del sabor `flavor` de la referencia `id` del catálogo normal, sin leer el DOM. Aplica las
 * reglas de siempre: referencia agotada o sabor inexistente no agregan; nunca más de 10 por sabor sumando catálogo y
 * Compra 5+ ni más que el stock público. Guarda, dispara `carrito:cambio` y avisa con un toast.
 * Devuelve `{ agregado }` (unidades agregadas) y, si no agregó nada, `motivo`.
 */
export function agregarItem({ id, flavor, qty }) {
  const p = BY_ID[id];
  if (!p) return { agregado: 0, motivo: 'Referencia no encontrada.' };
  if (p.status === 'agotado') return { agregado: 0, motivo: 'Producto agotado por ahora.' };
  if (!p.flavors.includes(flavor)) return { agregado: 0, motivo: 'Sabor no disponible.' };
  const remaining = remainingFor(id, flavor);
  const status = $('#cart-feedback');
  if (remaining <= 0) {
    const motivo = 'No puedes agregar más unidades de este sabor.';
    if (status) status.textContent = motivo;
    return { agregado: 0, motivo };
  }
  const agregado = Math.min(remaining, limitarCantidad(qty));
  const existing = cart.find((c) => c.id === id && c.flavor === flavor && c.mode !== 'bulk');
  if (existing) existing.qty += agregado;
  else cart.push({ id, flavor, qty: agregado, mode: 'normal' });
  saveCart();
  renderCart();
  if (status)
    status.textContent =
      agregado +
      ' ' +
      (agregado === 1 ? 'unidad agregada' : 'unidades agregadas') +
      ' de ' +
      nombreProducto(p.brand, p.model).completo +
      ', sabor ' +
      flavor +
      '. Máximo 10 por sabor.';
  avisarAgregado(p, flavor);
  return { agregado };
}

// Avisa que el carrito cambió (o se volvió a pintar): el contador y el panel del carrito, las tarjetas y el carrito de
// /pedido escuchan este evento.
export function renderCart() {
  document.dispatchEvent(new CustomEvent('carrito:cambio'));
}
// Aviso breve tras agregar al carrito, sin saltar de página: "Agregado: OS5000 · Mary Dream".
export function avisarAgregado(p, sabor) {
  toast('Agregado: ' + nombreProducto(p.brand, p.model).modelo + ' · ' + sabor, { tipo: 'exito' });
}
