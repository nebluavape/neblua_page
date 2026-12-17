// Página /pedido: formulario de un paso con su resumen, llamada a /orders y confirmación con el enlace de WhatsApp
// (ADR-002, ADR-009). El carrito se edita en el panel; aquí solo se resume.
import { wholesaleMeta } from './catalogo.js';
import { cart, setCart, saveCart, renderCart, cartTotal, cartPrice } from './carrito.js';
import { $, formatCOP } from './ui.js';
import { orderApi, storeWhatsapp, SERVER_ERROR } from './publico.js';
import { waLink, mensajePedido } from './whatsapp.js';
import { icono } from './iconos.js';
import { toast } from './movimiento.js';
import { visualProducto } from './productos-visual.js';
import { REGLAS_PEDIDO, errorCampo } from './validar-pedido.js';
import { nombreProducto, normalizarCelular, fechaHoraColombia } from '../comun/formato.js';
import { cerrarCarrito } from './panel-carrito.js';

let activeOrder = null,
  sending = false,
  llaveTurnstile = '';
const TEXTO_ESTADO = 'El servidor revisará precios y disponibilidad. El pago se verifica manualmente.';
let catalogoFallo = false;

function elemento(etiqueta, clase, texto = '') {
  const el = document.createElement(etiqueta);
  el.className = clase;
  el.textContent = texto;
  return el;
}

function showTurnstile() {
  const box = $('#checkoutTurnstile');
  if (!box || !llaveTurnstile || box.dataset.sitekey || $('#pedidoRejilla').hidden) return;
  box.className = 'pedido-turnstile cf-turnstile';
  box.dataset.sitekey = llaveTurnstile;
  box.dataset.theme = 'dark';
  box.hidden = false;
  const script = document.createElement('script');
  script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
  script.async = true;
  script.defer = true;
  document.head.append(script);
}

function filaResumen(p, titulo, detalle, total) {
  const fila = elemento('div', 'pedido-linea');
  if (p) {
    const foto = elemento('img', 'pedido-linea-foto');
    const visual = visualProducto(p);
    foto.src = visual.foto || p.photo || p.photoBox || '';
    foto.alt = '';
    foto.width = 56;
    foto.height = 56;
    foto.loading = 'lazy';
    foto.decoding = 'async';
    fila.append(foto);
  }
  const texto = elemento('div', 'pedido-linea-texto');
  texto.append(elemento('strong', '', titulo), elemento('small', '', detalle));
  fila.append(texto);
  if (Number.isFinite(total)) fila.append(elemento('span', 'precio pedido-linea-precio', formatCOP(total)));
  return fila;
}

// Una fila por producto normal y una sola por referencia de Compra 5+, que se vende surtida (ADR-036).
function filasResumen() {
  const surtidos = new Set();
  return cart.flatMap((c) => {
    const p = wholesaleMeta(c);
    if (!p) return [];
    const nombre = nombreProducto(p.brand, p.model).completo;
    if (c.mode !== 'bulk') {
      return [filaResumen(p, nombre, c.flavor + ' · ' + unidadesTexto(c.qty), c.qty * cartPrice(c))];
    }
    if (surtidos.has(c.id)) return [];
    surtidos.add(c.id);
    const unidades = cart.filter((x) => x.id === c.id && x.mode === 'bulk').reduce((n, x) => n + x.qty, 0);
    return [filaResumen(p, nombre, 'Surtido · Compra 5+ · ' + unidadesTexto(unidades), unidades * cartPrice(c))];
  });
}
const unidadesTexto = (n) => n + ' ' + (n === 1 ? 'unidad' : 'unidades');

// Muestra el estado de la página: confirmación, carrito vacío o formulario con su resumen.
function pintar() {
  const creado = Boolean(activeOrder),
    conCarrito = cart.length > 0;
  $('.pedido-cabecera').hidden = creado;
  $('#pedidoFallo').hidden = creado || !catalogoFallo;
  $('#pedidoVacio').hidden = creado || conCarrito || catalogoFallo;
  $('#pedidoRejilla').hidden = creado || !conCarrito;
  $('#checkoutDone').hidden = !creado;
  $('main.pedido').dataset.estado = creado ? 'creado' : conCarrito ? 'formulario' : 'vacio';
  if (creado || !conCarrito) return;
  $('#checkoutOrderItems').replaceChildren(...filasResumen());
  const total = formatCOP(cartTotal());
  $('#checkoutOrderTotal').textContent = total;
  $('#pedidoResumenTotal').textContent = total;
  showTurnstile();
}

const valorDe = (input) => (input.type === 'checkbox' ? input.checked : input.value);

function pintarError(input, mensaje) {
  const caja = input.closest('.campo, .pedido-casilla');
  caja.querySelector('.campo-error')?.remove();
  let error = null;
  if (mensaje) {
    error = elemento('p', 'campo-error');
    error.id = 'error-' + input.name;
    error.append(icono('alerta'), document.createTextNode(mensaje));
    input.setAttribute('aria-invalid', 'true');
    caja.append(error);
  } else {
    input.removeAttribute('aria-invalid');
  }
  const descripcion = [input.dataset.ayuda, error?.id].filter(Boolean).join(' ');
  if (descripcion) input.setAttribute('aria-describedby', descripcion);
  else input.removeAttribute('aria-describedby');
}

function validarEntrada(input) {
  const mensaje = errorCampo(input.name, valorDe(input));
  pintarError(input, mensaje);
  return mensaje;
}

// Valida todo el formulario y lleva el foco al primer error. El servidor vuelve a validar.
function formularioValido(form) {
  let primero = null;
  for (const nombre of Object.keys(REGLAS_PEDIDO)) {
    const input = form.elements.namedItem(nombre);
    if (validarEntrada(input) && !primero) primero = input;
  }
  primero?.focus();
  return !primero;
}

function leerCliente(form) {
  const valor = (nombre) => form.elements.namedItem(nombre).value.trim();
  return {
    nombre: valor('nombre'),
    celular: normalizarCelular(valor('celular')),
    ciudad: valor('ciudad'),
    direccion: valor('direccion'),
    indicaciones: valor('indicaciones'),
  };
}

function mostrarError(mensaje) {
  const caja = $('#pedidoError');
  $('p', caja).textContent = mensaje;
  caja.hidden = !mensaje;
}

async function submitOrder(event) {
  event.preventDefault();
  if (sending || activeOrder || !cart.length) return;
  const form = $('#checkoutForm'),
    btn = $('#checkoutSubmit');
  mostrarError('');
  if (!formularioValido(form)) return;
  sending = true;
  btn.setAttribute('aria-busy', 'true');
  $('#checkoutStatus').textContent = 'Registrando tu pedido…';
  try {
    const data = await orderApi('POST', {
      action: 'create',
      customer: leerCliente(form),
      items: cart.map((c) => ({ id: c.id, flavor: c.flavor, qty: c.qty, mode: c.mode })),
      adult: form.elements.namedItem('adulto').checked,
      privacyConsent: form.elements.namedItem('privacidad').checked,
      website: form.elements.namedItem('website').value,
      turnstileToken: window.turnstile?.getResponse?.() || '',
    });
    if (!data.order || !data.order.numero) throw Error(SERVER_ERROR);
    // El pedido ya existe: el carrito se vacía antes de pintar, para que un fallo al pintar no permita repetirlo.
    setCart([]);
    saveCart();
    form.reset();
    try {
      pintarConfirmacion(data.order, typeof data.whatsapp === 'string' ? data.whatsapp : storeWhatsapp);
    } catch {
      activeOrder = data.order;
      toast('Pedido ' + data.order.numero + ' registrado. Guarda este código.', { tipo: 'exito' });
    }
    renderCart();
  } catch (err) {
    mostrarError(err.message);
    window.turnstile?.reset?.();
  } finally {
    sending = false;
    btn.removeAttribute('aria-busy');
    $('#checkoutStatus').textContent = TEXTO_ESTADO;
  }
}

function pintarConfirmacion(order, whatsapp) {
  activeOrder = order;
  $('#orderDoneTitle').textContent = 'Pedido ' + order.numero;
  const hasta = fechaHoraColombia(order.expiraEn);
  $('#orderDoneReserva').textContent = hasta
    ? 'Reservamos tus productos hasta el ' + hasta + ' (hora de Colombia).'
    : 'Tus productos quedaron reservados.';
  $('#orderDoneItems').replaceChildren(
    ...(order.items || []).map((i) =>
      filaResumen(
        null,
        nombreProducto(i.marca, i.modelo).completo + (i.modo === 'bulk' ? ' · Compra 5+' : ''),
        i.sabor + ' · ' + unidadesTexto(i.cantidad),
        i.subtotal,
      ),
    ),
  );
  $('#orderDoneTotal').textContent = formatCOP(order.total);
  const href = waLink(whatsapp, mensajePedido(order)),
    link = $('#orderWhatsApp');
  if (href) link.href = href;
  else link.removeAttribute('href');
  link.hidden = !href;
  $('#orderWhatsAppMissing').hidden = !!href;
  pintar();
  window.scrollTo({ top: 0, behavior: 'instant' });
  $('#checkoutDone').focus({ preventScroll: true });
}

async function copiarCodigo() {
  try {
    await navigator.clipboard.writeText(activeOrder.numero);
    toast('Código copiado', { tipo: 'exito' });
  } catch {
    toast('No se pudo copiar. Anota el código.', { tipo: 'error' });
  }
}

// Conecta /pedido. Va antes del primer renderCart() para pintar desde el principio.
export function initPedido() {
  const form = $('#checkoutForm');
  // El envío se conecta primero: el formulario nunca queda visible sin su manejador.
  form.addEventListener('submit', submitOrder);
  document.addEventListener('carrito:cambio', () => {
    mostrarError('');
    pintar();
  });
  // En /pedido, "Hacer pedido" del panel solo lo cierra: navegar borraría lo ya escrito en el formulario.
  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-hacer-pedido]') || !cart.length || activeOrder) return;
    e.preventDefault();
    cerrarCarrito();
  });
  $('#pedidoReintentar').addEventListener('click', (e) => {
    e.currentTarget.setAttribute('aria-busy', 'true');
    location.reload();
  });
  $('#pedidoError').prepend(icono('alerta'));
  $('#pedidoResumen').open = matchMedia('(min-width: 900px)').matches;
  $('#pedidoEditar').addEventListener('click', () => $('#abrirCarrito')?.click());
  $('#copiarCodigo').addEventListener('click', copiarCodigo);
  // Al salir de un campo se valida si ya tiene algo escrito; una casilla, al cambiar.
  form.addEventListener('focusout', (e) => {
    if (e.target.name in REGLAS_PEDIDO && e.target.type !== 'checkbox' && e.target.value.trim())
      validarEntrada(e.target);
  });
  form.addEventListener('input', (e) => {
    if (e.target.getAttribute('aria-invalid') === 'true') validarEntrada(e.target);
  });
  form.addEventListener('change', (e) => {
    if (e.target.type === 'checkbox' && e.target.name in REGLAS_PEDIDO) validarEntrada(e.target);
  });
}

// Con los datos públicos cargados: Turnstile del formulario.
export function alCargarPublicoPedido(data) {
  llaveTurnstile = typeof data.turnstileSiteKey === 'string' ? data.turnstileSiteKey.trim() : '';
  showTurnstile();
}

// El catálogo no cargó: se avisa en lugar de decir que el carrito está vacío.
export function alFallarPedido() {
  catalogoFallo = true;
  pintar();
}
