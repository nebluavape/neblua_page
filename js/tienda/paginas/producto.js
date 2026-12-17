// Entrada de /producto/<slug> (DESIGN.md §12.3): resuelve el producto por slug (o por id, de enlaces viejos) y pinta
// la escena con su glow, el interruptor dispositivo/caja, los sabores con stock público, la cantidad y "Agregar al
// carrito" con vuelo. Las reglas (10 por sabor, stock, agotado) viven en agregarItem/remainingFor de carrito.js.
import { iniciarTienda } from '../main.js';
import { catalog, BULK_META, MAX_PER_FLAVOR, CAMPOS_FICHA } from '../catalogo.js';
import { stockOf, qtyInCart, remainingFor, agregarItem } from '../carrito.js';
import { disponible } from '../disponibilidad.js';
import { $, $$, formatCOP } from '../ui.js';
import { agregarConVuelo, pintarIconos } from '../panel-carrito.js';
import { movimiento } from '../movimiento.js';
import { visualProducto } from '../productos-visual.js';
import { nombreTransicion } from '../transicion-foto.js';
import { slugProducto, nombreProducto, puffsTexto } from '../../comun/formato.js';

const LIMITE = 'Máximo 10 por sabor, sumando Compra 5+.';
// "Quedan N" solo con stock real bajo (DESIGN.md §9).
const STOCK_BAJO = 3;

// Una ruta mal codificada (/producto/%E0%A4%A) no debe tumbar el módulo: se trata como no encontrada.
function parteDeRuta(ruta) {
  try {
    return decodeURIComponent(ruta.replace(/^\/producto\/?/, '').replace(/\/+$/, ''));
  } catch {
    return '';
  }
}
const parte = parteDeRuta(location.pathname);

export function buscarProducto(lista, valor) {
  return lista.find((p) => slugProducto(p.brand, p.model) === valor) || lista.find((p) => p.id === valor) || null;
}

const dom = {
  articulo: $('#producto'),
  foto: $('#productoFoto'),
  caja: $('#productoFotoCaja'),
  interruptor: $('.producto-interruptor'),
  sabores: $('#productoSabores'),
  cantidad: $('#productoCantidad'),
  menos: $('[data-paso="-1"]'),
  mas: $('[data-paso="1"]'),
  limite: $('#productoLimite'),
  agregar: $('#productoAgregar'),
  sinStock: $('#productoSinStock'),
  barra: $('#barraAgregar'),
  barraBoton: $('#barraAgregarBoton'),
};

// Estado de la página: producto, sabor elegido (y si lo eligió la persona) y cantidad.
const estado = { p: null, sabor: null, elegido: false, cantidad: 1 };

function texto(selector, valor) {
  const nodo = $(selector);
  if (nodo) nodo.textContent = valor;
}

function noEncontrado() {
  $('#productoNoEncontrado').hidden = false;
  dom.articulo.hidden = true;
  dom.barra.hidden = true;
  document.title = 'Referencia no encontrada | NEBLUA VAPE';
  const robots = document.createElement('meta');
  robots.name = 'robots';
  robots.content = 'noindex';
  document.head.append(robots);
}

function metadatos(p) {
  const n = nombreProducto(p.brand, p.model);
  document.title = [n.modelo, n.marca].filter(Boolean).join(' · ') + ' | NEBLUA VAPE';
  const puffs = puffsTexto(p.puffs);
  $('meta[name="description"]')?.setAttribute(
    'content',
    n.completo +
      (puffs ? ', ' + puffs : '') +
      ', ' +
      formatCOP(p.price) +
      '. Sabores con disponibilidad real. Solo mayores de 18.',
  );
}

function chipSabor(sabor) {
  const chip = document.createElement('button');
  chip.type = 'button';
  chip.className = 'chip';
  chip.dataset.sabor = sabor;
  chip.setAttribute('aria-pressed', 'false');
  const nombre = document.createElement('span');
  nombre.textContent = sabor;
  const nota = document.createElement('span');
  nota.className = 'chip-nota';
  nota.hidden = true;
  chip.append(nombre, nota);
  return chip;
}

const ETIQUETAS_FICHA = {
  bateria: 'Batería',
  potencia: 'Potencia',
  vidaUtil: 'Vida útil',
  recargable: 'Recargable',
  accesorios: 'Accesorios',
};

// Ficha técnica: solo los campos llenos, con textContent. Sin ficha, la sección queda oculta.
function pintarFicha(ficha) {
  const seccion = $('#productoFicha'),
    lista = $('#productoFichaLista');
  const filas = CAMPOS_FICHA.filter((k) => ficha?.[k]).map((k) => {
    const dt = document.createElement('dt'),
      dd = document.createElement('dd'),
      fila = document.createElement('div');
    dt.textContent = ETIQUETAS_FICHA[k];
    dd.textContent = ficha[k];
    fila.append(dt, dd);
    return fila;
  });
  lista.replaceChildren(...filas);
  seccion.hidden = !filas.length;
}

function pintarProducto(p) {
  const n = nombreProducto(p.brand, p.model),
    { foto, glow } = visualProducto(p);
  if (glow) dom.articulo.style.setProperty('--glow', glow);
  // Foto principal: la recortada del dispositivo (o la caja si no hay otra). Lleva el nombre de la transición.
  const principal = foto || p.photoBox || p.photo;
  if (principal && dom.foto.getAttribute('src') !== principal) dom.foto.src = principal;
  dom.foto.alt = n.completo;
  dom.foto.style.viewTransitionName = nombreTransicion(p.id);
  // Caja: photoBox del catálogo o, si no hay, su foto del catálogo normal (ilustración con la caja).
  const caja = p.photoBox || p.photo;
  // El interruptor ocupa su sitio desde el HTML (invisible mientras carga) para no empujar la ficha: se quita si no aplica.
  const conCaja = Boolean(foto && caja && caja !== foto);
  if (conCaja) {
    dom.caja.src = caja;
    dom.caja.alt = 'Caja de ' + n.completo;
  }
  dom.interruptor.hidden = !conCaja;
  const puffs = puffsTexto(p.puffs);
  texto('#productoMarca', [n.marca || p.brand, puffs].filter(Boolean).join(' · '));
  texto('#productoNombre', n.modelo);
  texto('#productoPrecio', formatCOP(p.price));
  const descripcion = $('#productoDescripcion');
  descripcion.textContent = p.description;
  descripcion.hidden = !p.description;
  pintarFicha(p.ficha);
  const mayor = BULK_META[p.id];
  if (mayor) {
    $('#productoMayorEnlace').href = '/mayoristas#compra5-' + p.id;
    texto('#productoMayorEnlace span', formatCOP(mayor.price));
    $('#productoMayor').hidden = false;
  }
  dom.sabores.replaceChildren(...p.flavors.map(chipSabor));
  metadatos(p);
  dom.articulo.dataset.estado = 'listo';
  dom.articulo.removeAttribute('aria-busy');
}

// Sincroniza chips, cantidad, límite y botones con el stock público y el carrito.
function sincronizar() {
  const p = estado.p;
  if (!p) return;
  for (const chip of $$('.chip', dom.sabores)) {
    const sabor = chip.dataset.sabor,
      stock = stockOf(p.id, sabor),
      agotado = !disponible(p, sabor),
      nota = $('.chip-nota', chip);
    chip.setAttribute('aria-disabled', String(agotado));
    nota.textContent = agotado ? 'Agotado' : stock !== undefined && stock <= STOCK_BAJO ? 'Quedan ' + stock : '';
    nota.hidden = !nota.textContent;
  }
  // Preselección: el primer sabor con stock, salvo que la persona haya elegido uno que siga disponible.
  if (!(estado.elegido && estado.sabor && disponible(p, estado.sabor))) {
    estado.sabor = p.flavors.find((s) => disponible(p, s)) ?? null;
    estado.elegido = false;
  }
  for (const chip of $$('.chip', dom.sabores))
    chip.setAttribute('aria-pressed', String(chip.dataset.sabor === estado.sabor));

  const restantes = estado.sabor ? remainingFor(p.id, estado.sabor) : 0,
    enCarrito = estado.sabor ? qtyInCart(p.id, estado.sabor) : 0;
  estado.cantidad = Math.max(1, Math.min(estado.cantidad, restantes || 1));
  dom.cantidad.textContent = String(estado.cantidad);
  dom.menos.disabled = restantes === 0 || estado.cantidad <= 1;
  dom.mas.disabled = restantes === 0 || estado.cantidad >= restantes;
  dom.agregar.disabled = restantes === 0;
  dom.barraBoton.disabled = restantes === 0;
  dom.sinStock.hidden = estado.sabor !== null;

  let detalle = '';
  if (estado.sabor && restantes === 0 && enCarrito >= MAX_PER_FLAVOR)
    detalle = ' Ya tienes 10 de este sabor en el carrito.';
  else if (estado.sabor && restantes === 0 && enCarrito > 0)
    detalle = ' Ya tienes en el carrito todas las unidades disponibles de este sabor.';
  else if (enCarrito > 0) detalle = ' Ya tienes ' + enCarrito + ' de este sabor en el carrito.';
  dom.limite.textContent = LIMITE + detalle;
  dom.barraBoton.textContent = 'Agregar · ' + formatCOP(p.price * estado.cantidad);
}

// La foto que se ve ahora (dispositivo o caja): origen del vuelo al carrito.
const fotoVisible = () =>
  $('[data-foto="caja"]', dom.interruptor)?.getAttribute('aria-pressed') === 'true' ? dom.caja : dom.foto;

function agregar() {
  const p = estado.p;
  if (!p || !estado.sabor) return;
  agregarConVuelo(fotoVisible(), () => {
    const { agregado } = agregarItem({ id: p.id, flavor: estado.sabor, qty: estado.cantidad });
    if (agregado) estado.cantidad = 1;
    sincronizar();
    return agregado > 0;
  });
}

// Interruptor dispositivo / caja: fundido cruzado con cruzar() de js/motion.js (o su respaldo).
function cambiarFoto(boton) {
  if (boton.getAttribute('aria-pressed') === 'true') return;
  const aCaja = boton.dataset.foto === 'caja';
  for (const b of $$('[data-foto]', dom.interruptor)) b.setAttribute('aria-pressed', String(b === boton));
  const [sale, entra] = aCaja ? [dom.foto, dom.caja] : [dom.caja, dom.foto];
  movimiento()
    .then((m) => m.cruzar(sale, entra))
    .catch(() => {});
}

// Barra fija inferior (móvil): visible mientras el botón principal está fuera de pantalla. Solo cambia una clase
// (opacidad en CSS); nunca se anima la posición.
let observador = null;
function observarBarra() {
  if (!('IntersectionObserver' in window)) return;
  observador ??= new IntersectionObserver(([entrada]) => {
    const visible = !entrada.isIntersecting && estado.p !== null;
    dom.barra.classList.toggle('barra-agregar-visible', visible);
    dom.barra.inert = !visible;
  });
  // Observar de nuevo da una lectura inicial: el botón pasa de oculto (cargando) a visible al pintar el producto.
  observador.unobserve(dom.agregar);
  observador.observe(dom.agregar);
}

function conectar() {
  pintarIconos($('#contenido'));
  document.addEventListener('carrito:cambio', sincronizar);
  dom.sabores.addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip || chip.getAttribute('aria-disabled') === 'true') return;
    estado.sabor = chip.dataset.sabor;
    estado.elegido = true;
    estado.cantidad = 1;
    sincronizar();
  });
  dom.menos.addEventListener('click', () => {
    estado.cantidad -= 1;
    sincronizar();
  });
  dom.mas.addEventListener('click', () => {
    estado.cantidad += 1;
    sincronizar();
  });
  dom.agregar.addEventListener('click', agregar);
  dom.barraBoton.addEventListener('click', agregar);
  dom.interruptor.addEventListener('click', (e) => {
    const boton = e.target.closest('[data-foto]');
    if (boton) cambiarFoto(boton);
  });
  $('#productoReintentar')?.addEventListener('click', () => location.reload());
}

function pintar() {
  const p = buscarProducto(catalog, parte);
  if (!p) return noEncontrado();
  // Enlace viejo por id (/producto/mo): se canoniza al slug sin recargar.
  const slug = slugProducto(p.brand, p.model);
  if (parte !== slug) history.replaceState(null, '', '/producto/' + slug + location.search + location.hash);
  estado.p = p;
  pintarProducto(p);
  sincronizar();
  observarBarra();
}

function alFallar() {
  dom.articulo.hidden = true;
  $('#productoError').hidden = false;
}

iniciarTienda({ conectar, pintar, listo: sincronizar, alCargarPublico: sincronizar, alFallar });
