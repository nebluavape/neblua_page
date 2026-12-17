// Utilidades DOM del panel. `h` crea elementos con textContent: los datos del servidor nunca
// pasan por innerHTML.
import { aCsv } from './logica.js';

export const $ = (s, base = document) => base.querySelector(s);

// h('button', { class: 'ghost', onclick }, 'Texto', otroNodo). Atributos null/false se omiten.
export function h(tag, attrs = {}, ...hijos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false || k === 'value') continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of hijos.flat(Infinity))
    if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : String(c));
  // value al final: en <select> las opciones ya existen y en <textarea> el atributo no sirve.
  if (attrs?.value !== undefined && attrs.value !== null) el.value = String(attrs.value);
  return el;
}

const COP = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });
export const dinero = (n) => (n === null || n === undefined || n === '' ? '—' : COP.format(Number(n) || 0));

let temporizador = null;
export function aviso(msg, error = false) {
  const e = $('#toast');
  e.textContent = msg;
  e.className = 'toast' + (error ? ' error' : '');
  clearTimeout(temporizador);
  temporizador = setTimeout(() => e.classList.add('hidden'), 5000);
}

// Descarga una matriz de filas como CSV protegido (BOM para que Excel lea las tildes).
export function descargarCsv(filas, nombre) {
  if (!filas.length) return aviso('No hay registros para exportar.', true);
  const a = h('a', {
    href: URL.createObjectURL(new Blob(['﻿' + aCsv(filas)], { type: 'text/csv;charset=utf-8' })),
    download: nombre,
  });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// Campo con etiqueta: campo('Mes', h('input', {...})).
export const campo = (etiqueta, control, clase = 'field') => h('label', { class: clase }, etiqueta, control);

// Tabla que en pantallas estrechas se ve como lista (cada celda lleva su etiqueta).
export function tabla(columnas, filas) {
  return h(
    'div',
    { class: 'table-wrap' },
    h(
      'table',
      { class: 'tabla' },
      h(
        'thead',
        {},
        h(
          'tr',
          {},
          columnas.map((c) => h('th', { scope: 'col' }, c)),
        ),
      ),
      h(
        'tbody',
        {},
        filas.map((f) =>
          h(
            'tr',
            {},
            f.map((celda, i) => h('td', { 'data-label': columnas[i] }, h('span', {}, celda))),
          ),
        ),
      ),
    ),
  );
}

// Ejecuta una acción con el botón deshabilitado mientras espera; muestra el error en el aviso.
export async function conBoton(boton, fn) {
  if (boton) boton.disabled = true;
  try {
    return await fn();
  } catch (e) {
    aviso(e.message, true);
  } finally {
    if (boton) boton.disabled = false;
  }
}

// replaceChildren que ignora null/false/'' (Element.append convertiría null en el texto "null").
export function poner(el, ...hijos) {
  el.replaceChildren(...hijos.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false && x !== ''));
}
