// Selección de referencias del hero y del banner de Compra 5+ (funciones puras).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REFERENCIAS_HERO, referenciasDisponibles, referenciaCompra5 } from '../js/tienda/hero-referencias.js';

const p = (id, price = 30000) => ({ id, price });
const todos = () => true;

test('la lista inicial es MO5000, OS5000, BC PRO 2026, Mate Kit 50K y Spaceship 17000, en ese orden', () => {
  assert.deepEqual(REFERENCIAS_HERO, ['mo', 'os', 'eb', 'angel', 'bugatti']);
});

test('respeta el orden de la lista, no el del catálogo', () => {
  const lista = referenciasDisponibles([p('bugatti'), p('os'), p('mo')], todos);
  assert.deepEqual(
    lista.map((x) => x.id),
    ['mo', 'os', 'bugatti'],
  );
});

test('una referencia agotada nunca entra a la rotación', () => {
  const lista = referenciasDisponibles([p('mo'), p('os')], (x) => x.id !== 'mo');
  assert.deepEqual(
    lista.map((x) => x.id),
    ['os'],
  );
});

test('ignora productos fuera de la lista y tolera catálogo vacío', () => {
  assert.deepEqual(referenciasDisponibles([p('snoopy')], todos), []);
  assert.deepEqual(referenciasDisponibles(undefined, todos), []);
});

test('la lista se puede cambiar en un solo sitio', () => {
  const lista = referenciasDisponibles([p('a'), p('b')], todos, ['b', 'a']);
  assert.deepEqual(
    lista.map((x) => x.id),
    ['b', 'a'],
  );
});

test('Compra 5+ toma la primera referencia con precio por mayor real, menor al detal y con stock', () => {
  const precios = { mo: 25000, os: 25000 };
  const r = referenciaCompra5([p('sin'), p('mo'), p('os')], (x) => precios[x.id], todos);
  assert.equal(r.id, 'mo');
});

test('Compra 5+ descarta referencias sin stock', () => {
  const r = referenciaCompra5(
    [p('mo'), p('os')],
    () => 25000,
    (x) => x.id === 'os',
  );
  assert.equal(r.id, 'os');
});

test('Compra 5+ no inventa ahorro: el precio por mayor debe ser menor que el detal', () => {
  assert.equal(
    referenciaCompra5([p('mo', 25000)], () => 25000, todos),
    null,
  );
  assert.equal(
    referenciaCompra5([p('mo', 20000)], () => 25000, todos),
    null,
  );
});

test('Compra 5+ devuelve null sin precio válido o sin catálogo', () => {
  assert.equal(
    referenciaCompra5([p('mo')], () => undefined, todos),
    null,
  );
  assert.equal(
    referenciaCompra5([p('mo')], () => 0, todos),
    null,
  );
  assert.equal(
    referenciaCompra5(undefined, () => 1, todos),
    null,
  );
});
