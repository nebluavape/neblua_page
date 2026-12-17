// Lógica pura de los filtros del catálogo (/catalogo): marca, rango de puffs y búsqueda sin tildes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizar, puffsNumero, rangoPuffs, filtrarCatalogo, marcasDe } from '../js/tienda/filtros.js';

const p = (id, brand, model, puffs, flavors = ['Fresa']) => ({ id, brand, model, puffs, flavors });
const CATALOGO = [
  p('mo', 'LOST MARY', 'MO5000', '5.000 puffs', ['Blue Razz Ice', 'Piña Colada']),
  p('space', 'SPACE MAX', 'BX8000 NOVA', '8.000 puffs', ['Sandía Hielo']),
  p('x8001', 'MARCA X', 'X1', '8.001 puffs', ['Menta']),
  p('bugatti', 'BUGATTI', 'Spaceship 17000', '17.000 puffs', ['Mango']),
  p('x20000', 'MARCA X', 'X2', '20.000 puffs', ['Uva']),
  p('x20001', 'MARCA Y', 'X3', '20.001 puffs', ['Limón']),
  p('eb', 'EBCREATE', 'BC PRO 2026', '40.000 puffs', ['Maracuyá']),
  p('os', 'LOST MARY', 'OS5000', '5.000 puffs', ['Mary Dream']),
];
const ids = (lista) => lista.map((x) => x.id);

test('normalizar quita tildes, pasa a minúsculas y recorta espacios', () => {
  assert.equal(normalizar('  Piña COLADA  '), 'pina colada');
  assert.equal(normalizar('Maracuyá'), 'maracuya');
  assert.equal(normalizar(null), '');
  assert.equal(normalizar(undefined), '');
});

test('puffsNumero interpreta los formatos del catálogo', () => {
  assert.equal(puffsNumero('5.000 puffs'), 5000);
  assert.equal(puffsNumero('40.000 puffs'), 40000);
  assert.equal(puffsNumero('15K'), 15000);
  assert.equal(puffsNumero(8000), 8000);
  assert.equal(puffsNumero('800'), 800);
  assert.equal(puffsNumero('sin dato'), null);
  assert.equal(puffsNumero(''), null);
});

test('rangoPuffs respeta los bordes 8000, 8001, 20000 y 20001', () => {
  assert.equal(rangoPuffs(5000), 'bajo');
  assert.equal(rangoPuffs(8000), 'bajo');
  assert.equal(rangoPuffs(8001), 'medio');
  assert.equal(rangoPuffs(20000), 'medio');
  assert.equal(rangoPuffs(20001), 'alto');
  assert.equal(rangoPuffs(50000), 'alto');
  assert.equal(rangoPuffs(null), null);
  assert.equal(rangoPuffs(NaN), null);
});

test('sin filtros devuelve todo en el mismo orden', () => {
  assert.deepEqual(ids(filtrarCatalogo(CATALOGO, {})), ids(CATALOGO));
  assert.deepEqual(ids(filtrarCatalogo(CATALOGO)), ids(CATALOGO));
  assert.deepEqual(ids(filtrarCatalogo(CATALOGO, { marca: '', puffs: '', q: '  ' })), ids(CATALOGO));
});

test('filtra por marca exacta (sin distinguir mayúsculas ni tildes)', () => {
  assert.deepEqual(ids(filtrarCatalogo(CATALOGO, { marca: 'LOST MARY' })), ['mo', 'os']);
  assert.deepEqual(ids(filtrarCatalogo(CATALOGO, { marca: 'lost mary' })), ['mo', 'os']);
  assert.deepEqual(ids(filtrarCatalogo(CATALOGO, { marca: 'LOST' })), []);
});

test('filtra por cada rango de puffs con sus bordes', () => {
  assert.deepEqual(ids(filtrarCatalogo(CATALOGO, { puffs: 'bajo' })), ['mo', 'space', 'os']);
  assert.deepEqual(ids(filtrarCatalogo(CATALOGO, { puffs: 'medio' })), ['x8001', 'bugatti', 'x20000']);
  assert.deepEqual(ids(filtrarCatalogo(CATALOGO, { puffs: 'alto' })), ['x20001', 'eb']);
  assert.deepEqual(ids(filtrarCatalogo(CATALOGO, { puffs: 'inventado' })), ids(CATALOGO));
});

test('un producto con puffs no interpretables solo sale sin filtro de puffs', () => {
  const lista = [...CATALOGO, p('raro', 'RARA', 'R1', 'ilimitados')];
  assert.ok(ids(filtrarCatalogo(lista, {})).includes('raro'));
  for (const r of ['bajo', 'medio', 'alto']) assert.ok(!ids(filtrarCatalogo(lista, { puffs: r })).includes('raro'));
});

test('busca por marca, modelo y sabor', () => {
  assert.deepEqual(ids(filtrarCatalogo(CATALOGO, { q: 'bugatti' })), ['bugatti']);
  assert.deepEqual(ids(filtrarCatalogo(CATALOGO, { q: 'bx8000' })), ['space']);
  assert.deepEqual(ids(filtrarCatalogo(CATALOGO, { q: 'blue razz' })), ['mo']);
});

test('la búsqueda ignora tildes y mayúsculas en ambos lados', () => {
  assert.deepEqual(ids(filtrarCatalogo(CATALOGO, { q: 'pina' })), ['mo']);
  assert.deepEqual(ids(filtrarCatalogo(CATALOGO, { q: 'PIÑA colada' })), ['mo']);
  assert.deepEqual(ids(filtrarCatalogo(CATALOGO, { q: 'sandia' })), ['space']);
  assert.deepEqual(ids(filtrarCatalogo(CATALOGO, { q: 'maracuyá' })), ['eb']);
  assert.deepEqual(ids(filtrarCatalogo(CATALOGO, { q: 'MARACUYA' })), ['eb']);
});

test('la búsqueda con varias palabras exige todas (en cualquier orden)', () => {
  assert.deepEqual(ids(filtrarCatalogo(CATALOGO, { q: 'razz lost' })), ['mo']);
  assert.deepEqual(ids(filtrarCatalogo(CATALOGO, { q: 'lost uva' })), []);
});

test('combina marca, puffs y búsqueda', () => {
  assert.deepEqual(ids(filtrarCatalogo(CATALOGO, { marca: 'MARCA X', puffs: 'medio' })), ['x8001', 'x20000']);
  assert.deepEqual(ids(filtrarCatalogo(CATALOGO, { marca: 'MARCA X', puffs: 'medio', q: 'menta' })), ['x8001']);
  assert.deepEqual(ids(filtrarCatalogo(CATALOGO, { marca: 'LOST MARY', puffs: 'alto' })), []);
});

test('sin resultados devuelve una lista vacía y una lista vacía devuelve vacío', () => {
  assert.deepEqual(filtrarCatalogo(CATALOGO, { q: 'zzz' }), []);
  assert.deepEqual(filtrarCatalogo([], { marca: 'LOST MARY' }), []);
  assert.deepEqual(filtrarCatalogo(null, {}), []);
});

test('marcasDe lista las marcas sin repetir, en orden de aparición', () => {
  assert.deepEqual(marcasDe(CATALOGO), ['LOST MARY', 'SPACE MAX', 'MARCA X', 'BUGATTI', 'MARCA Y', 'EBCREATE']);
});

test('no modifica la lista original', () => {
  const copia = ids(CATALOGO);
  filtrarCatalogo(CATALOGO, { marca: 'LOST MARY', q: 'mary' });
  assert.deepEqual(ids(CATALOGO), copia);
});
