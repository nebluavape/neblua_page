// Regla única de disponibilidad pública (inicio, catálogo y producto dicen lo mismo).
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

globalThis.window = {};
const { disponible, conStock } = await import('../js/tienda/disponibilidad.js');

const clave = (id, sabor) => JSON.stringify([id, sabor]);
const p = (status = 'disponible') => ({ id: 'mo', status, flavors: ['Fresa', 'Uva'] });

beforeEach(() => {
  delete globalThis.window.nebluaStock;
});

test('sin datos públicos el sabor cuenta como disponible', () => {
  assert.equal(disponible(p(), 'Fresa'), true);
  assert.equal(conStock(p()), true);
});

test('con datos, un sabor con stock está disponible y uno en 0 no', () => {
  globalThis.window.nebluaStock = { [clave('mo', 'Fresa')]: 3, [clave('mo', 'Uva')]: 0 };
  assert.equal(disponible(p(), 'Fresa'), true);
  assert.equal(disponible(p(), 'Uva'), false);
});

test('un sabor sin stock registrado cuenta como agotado', () => {
  globalThis.window.nebluaStock = {};
  assert.equal(disponible(p(), 'Fresa'), false);
});

test('la referencia tiene stock si al menos un sabor lo tiene', () => {
  globalThis.window.nebluaStock = { [clave('mo', 'Fresa')]: 0, [clave('mo', 'Uva')]: 1 };
  assert.equal(conStock(p()), true);
});

test('la referencia queda agotada con todos sus sabores en 0, aunque su estado no lo diga', () => {
  globalThis.window.nebluaStock = { [clave('mo', 'Fresa')]: 0, [clave('mo', 'Uva')]: 0 };
  assert.equal(conStock(p()), false);
});

test('el estado "agotado" manda aunque haya stock', () => {
  globalThis.window.nebluaStock = { [clave('mo', 'Fresa')]: 9, [clave('mo', 'Uva')]: 9 };
  assert.equal(conStock(p('agotado')), false);
});
