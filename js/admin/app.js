// Punto de entrada del panel privado. La seguridad real se aplica en netlify/functions (ops, auth):
// el panel solo oculta lo que el rol no puede usar.
import { AUTH, request } from './api.js';
import { $, aviso, h } from './dom.js';
import { pestanasPorRol } from './logica.js';
import { fechaHoraColombia } from '../comun/formato.js';
import * as resumen from './vistas/resumen.js';
import * as pedidos from './vistas/pedidos.js';
import * as productos from './vistas/productos.js';
import * as stock from './vistas/stock.js';
import * as precios from './vistas/precios.js';
import * as gastos from './vistas/gastos.js';
import * as reportes from './vistas/reportes.js';
import * as historial from './vistas/historial.js';
import * as ajustes from './vistas/ajustes.js';

const VISTAS = { resumen, pedidos, productos, stock, precios, gastos, reportes, historial, ajustes };
const ROLES = { principal: 'Principal', respaldo: 'Respaldo', encargado: 'Encargado' };

let rol = null,
  pestana = 'resumen',
  carga = 0;

function mostrarLogin(mensaje = '') {
  rol = null;
  $('#login').hidden = false;
  $('#app').hidden = true;
  $('#logout').classList.add('hidden');
  $('#who').textContent = 'Sin sesión';
  $('#loginMessage').textContent = mensaje;
}

async function iniciar() {
  try {
    const sesion = await request(AUTH);
    if (!sesion.role || !ROLES[sesion.role]) {
      mostrarLogin(sesion.configured ? 'Ingresa con tu contraseña privada.' : 'Falta configurar el acceso en Netlify.');
      return;
    }
    rol = sesion.role;
    $('#login').hidden = true;
    $('#app').hidden = false;
    $('#logout').classList.remove('hidden');
    // Con los usuarios por defecto el nombre es el rol: no se repite ("principal · Principal").
    const usuario = sesion.username || rol;
    $('#who').textContent = usuario === rol ? ROLES[rol] : usuario + ' · ' + ROLES[rol];
    const tabs = pestanasPorRol(rol);
    if (!tabs.some((t) => t.id === pestana)) pestana = 'resumen';
    $('#nav').replaceChildren(...tabs.map((t) => h('button', { type: 'button', dataset: { tab: t.id } }, t.etiqueta)));
    await cargar();
  } catch (e) {
    mostrarLogin('No se pudo conectar al servidor: ' + e.message);
  }
}

// Pinta la pestaña actual. `carga` evita que una respuesta lenta pise una pestaña más nueva.
async function cargar() {
  if (!rol) return;
  const id = ++carga;
  for (const b of $('#nav').querySelectorAll('button')) {
    const activa = b.dataset.tab === pestana;
    b.classList.toggle('active', activa);
    b.setAttribute('aria-current', activa ? 'page' : 'false');
  }
  $('#nav .active')?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'instant' });
  const vista = $('#view');
  vista.replaceChildren(h('p', { class: 'muted' }, 'Consultando registros guardados…'));
  const contenedor = h('div');
  try {
    await VISTAS[pestana].render(contenedor, { rol, recargar: cargar, vigente: () => id === carga });
    if (id !== carga) return;
    vista.replaceChildren(contenedor);
    $('#lastSync').textContent =
      'Datos consultados del servidor · ' + fechaHoraColombia(Date.now()) + ' · Rol: ' + ROLES[rol];
  } catch (e) {
    if (id !== carga) return;
    if (e.status === 401) return mostrarLogin('Tu sesión terminó. Ingresa de nuevo.');
    vista.replaceChildren(
      h('h2', {}, 'Error de conexión'),
      h('p', {}, e.message),
      h('button', { class: 'ghost', type: 'button', onclick: cargar }, 'Reintentar'),
    );
    aviso(e.message, true);
  }
}

$('#loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await request(AUTH + '?action=login', 'POST', { username: $('#username').value, password: $('#password').value });
    $('#password').value = '';
    await iniciar();
    aviso('Sesión iniciada.');
  } catch (err) {
    $('#loginMessage').textContent = err.message;
  }
});

$('#logout').addEventListener('click', async () => {
  try {
    await request(AUTH + '?action=logout', 'POST', {});
  } finally {
    mostrarLogin('Sesión cerrada.');
  }
});

$('#nav').addEventListener('click', (e) => {
  const b = e.target.closest('[data-tab]');
  if (!b) return;
  pestana = b.dataset.tab;
  cargar();
});

iniciar();
