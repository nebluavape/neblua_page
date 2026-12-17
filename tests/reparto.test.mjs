// Reparto de Compra 5+ surtida (js/tienda/reparto.js): sabores reales, parejo y sin pasar el máximo de cada sabor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { repartirSurtido } from '../js/tienda/reparto.js';

const sabores = (...maximos) => maximos.map((max, i) => ({ flavor: 'S' + i, max }));
const suma = (filas) => filas.reduce((n, f) => n + f.qty, 0);

test('5 unidades con 7 sabores: un sabor distinto por unidad', () => {
  const r = repartirSurtido(sabores(10, 10, 10, 10, 10, 10, 10), 5);
  assert.equal(r.length, 5);
  assert.ok(r.every((f) => f.qty === 1));
});

test('reparte parejo: la diferencia entre sabores es de máximo 1', () => {
  const r = repartirSurtido(sabores(10, 10, 10), 8);
  assert.equal(suma(r), 8);
  const cantidades = r.map((f) => f.qty);
  assert.ok(Math.max(...cantidades) - Math.min(...cantidades) <= 1);
});

test('empieza por los sabores con más unidades disponibles', () => {
  const r = repartirSurtido(sabores(1, 8, 4), 2);
  assert.deepEqual(
    r.map((f) => f.flavor),
    ['S1', 'S2'],
  );
});

test('nunca pasa el máximo de un sabor', () => {
  const entrada = sabores(1, 2, 10);
  const r = repartirSurtido(entrada, 12);
  assert.equal(suma(r), 12);
  for (const fila of r) assert.ok(fila.qty <= entrada.find((e) => e.flavor === fila.flavor).max);
});

test('ignora los sabores sin unidades disponibles', () => {
  const r = repartirSurtido(sabores(0, 6, -1), 5);
  assert.deepEqual(r, [{ flavor: 'S1', qty: 5 }]);
});

test('devuelve vacío si no caben o el total no es válido', () => {
  assert.deepEqual(repartirSurtido(sabores(2, 2), 5), []);
  assert.deepEqual(repartirSurtido(sabores(10), 0), []);
  assert.deepEqual(repartirSurtido(sabores(10), 2.5), []);
  assert.deepEqual(repartirSurtido([], 5), []);
});

test('no modifica la lista recibida', () => {
  const entrada = sabores(3, 9);
  const copia = structuredClone(entrada);
  repartirSurtido(entrada, 4);
  assert.deepEqual(entrada, copia);
});
