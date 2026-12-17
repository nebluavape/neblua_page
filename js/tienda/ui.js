// Utilidades DOM, formato, búsqueda y verificación de edad.
import { catalog, rutaProducto } from './catalogo.js';
import { nombreProducto } from '../comun/formato.js';

export const $ = (q, base = document) => base.querySelector(q);
export const $$ = (q, base = document) => Array.from(base.querySelectorAll(q));
export const formatCOP = (n) => '$' + Math.round(n).toLocaleString('es-CO');

let abridorBusqueda = null;
export function openSearch() {
  const el = $('#searchbox');
  abridorBusqueda = document.activeElement;
  el.classList.add('open');
  $('#searchInput').focus();
}
export function closeSearch() {
  const el = $('#searchbox');
  if (!el?.classList.contains('open')) return;
  el.classList.remove('open');
  // El foco vuelve al botón que abrió la búsqueda.
  if (abridorBusqueda instanceof HTMLElement && abridorBusqueda.isConnected) abridorBusqueda.focus();
  abridorBusqueda = null;
}

function enlaceBusqueda(p) {
  const nombre = nombreProducto(p.brand, p.model);
  const a = document.createElement('a');
  a.className = 'search-link';
  a.href = rutaProducto(p);
  if (nombre.marca) {
    const marca = document.createElement('span');
    marca.className = 'search-link-marca';
    marca.textContent = nombre.marca;
    a.append(marca);
  }
  const modelo = document.createElement('strong');
  modelo.textContent = nombre.modelo;
  const precio = document.createElement('span');
  precio.className = 'precio';
  precio.textContent = formatCOP(p.price);
  a.append(modelo, precio);
  return a;
}
export function searchProducts(value) {
  const q = value.toLocaleLowerCase('es').trim();
  const el = $('#searchResults');
  if (!q) {
    el.textContent = 'Escribe una marca, referencia o sabor para buscar.';
    return;
  }
  const matches = catalog.filter((p) =>
    (p.brand + ' ' + p.model + ' ' + p.flavors.join(' ')).toLocaleLowerCase('es').includes(q),
  );
  if (matches.length) el.replaceChildren(...matches.map(enlaceBusqueda));
  else el.textContent = 'No encontramos esa referencia o sabor.';
}

// Verificación de edad recordada 30 días (localStorage); si no hay almacenamiento local, vale para la pestaña.
export const EDAD_KEY = 'neblua_edad_v1';
export const EDAD_VIGENCIA_MS = 30 * 24 * 60 * 60 * 1000;
export function edadVigente(valor, ahora = Date.now()) {
  try {
    const dato = JSON.parse(valor);
    const fecha = Date.parse(dato?.fecha);
    return dato?.aceptada === true && Number.isFinite(fecha) && fecha <= ahora && ahora - fecha < EDAD_VIGENCIA_MS;
  } catch {
    return false;
  }
}
function edadAceptada() {
  for (const almacen of ['localStorage', 'sessionStorage']) {
    try {
      if (edadVigente(window[almacen].getItem(EDAD_KEY))) return true;
    } catch {}
  }
  return false;
}
function recordarEdad() {
  const valor = JSON.stringify({ aceptada: true, fecha: new Date().toISOString() });
  try {
    localStorage.setItem(EDAD_KEY, valor);
    return;
  } catch {}
  try {
    sessionStorage.setItem(EDAD_KEY, valor);
  } catch {}
}

export function initAgeGate() {
  // Comprobación de edad al entrar: solo autodeclaración, no reemplaza verificación de identidad.
  const ageGate = $('#nebluaAgeGate');
  if (ageGate) {
    ageGate.hidden = edadAceptada();
    $('#ageYes').addEventListener('click', () => {
      recordarEdad();
      ageGate.hidden = true;
    });
    $('#ageNo').addEventListener('click', () => {
      ageGate.querySelector('p').textContent = 'No puedes continuar sin ser mayor de edad.';
      $('#ageYes').hidden = true;
    });
  }
}
