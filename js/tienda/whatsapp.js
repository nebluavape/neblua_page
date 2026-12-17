// Enlaces y mensajes de WhatsApp (wa.me). Único lugar donde se arman (ADR-003).
// El número de la tienda no vive en el código: llega de /orders?view=public (ADR-009).
import { formatCOP } from './ui.js';
import { nombreProducto } from '../comun/formato.js';

// Enlace wa.me al número indicado (solo dígitos, con indicativo). Sin número válido devuelve ''.
export function waLink(numero, texto) {
  const digits = typeof numero === 'string' ? numero.trim() : '';
  if (!/^\d{8,15}$/.test(digits)) return '';
  return 'https://wa.me/' + digits + (texto ? '?text=' + encodeURIComponent(texto) : '');
}

// Mensaje del pedido creado: código, ítems y total. Sin datos personales.
export function mensajePedido(order) {
  const lines = (order.items || []).map(
    (i) =>
      '• ' +
      nombreProducto(i.marca, i.modelo).completo +
      ' · ' +
      i.sabor +
      ' × ' +
      i.cantidad +
      (i.modo === 'bulk' ? ' (Compra 5+)' : ''),
  );
  return ['Pedido ' + order.numero, ...lines, 'Total: ' + formatCOP(order.total)].join('\n');
}
