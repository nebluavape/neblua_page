// Validación de cliente del formulario de pedido (js/tienda/validar-pedido.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REGLAS_PEDIDO, errorCampo } from '../js/tienda/validar-pedido.js';

test('el celular debe ser colombiano de 10 dígitos que empiece por 3', () => {
  assert.equal(errorCampo('celular', '3000000000'), '');
  assert.equal(errorCampo('celular', '300 000 0000'), '');
  assert.match(errorCampo('celular', '12345'), /10 dígitos/);
  assert.match(errorCampo('celular', '1000000000'), /empezar por 3/);
});

test('los textos exigen su largo mínimo sin contar espacios', () => {
  assert.notEqual(errorCampo('nombre', '  a  '), '');
  assert.equal(errorCampo('nombre', 'Ana'), '');
  assert.notEqual(errorCampo('ciudad', ' '), '');
  assert.equal(errorCampo('ciudad', 'Cali'), '');
  assert.notEqual(errorCampo('direccion', 'Cr 1'), '');
  assert.equal(errorCampo('direccion', 'Cr 1 # 2-3'), '');
  // El servidor colapsa los espacios internos antes de medir: "Cl   1" queda en 4 caracteres.
  assert.notEqual(errorCampo('direccion', 'Cl   1'), '');
});

test('edad y privacidad solo pasan si la casilla está marcada', () => {
  for (const casilla of ['adulto', 'privacidad']) {
    assert.equal(errorCampo(casilla, true), '');
    assert.notEqual(errorCampo(casilla, false), '');
    assert.notEqual(errorCampo(casilla, 'true'), '');
  }
});

test('un campo sin regla no da error y las indicaciones son opcionales', () => {
  assert.equal(errorCampo('indicaciones', ''), '');
  assert.equal(errorCampo('website', 'x'), '');
  assert.deepEqual(Object.keys(REGLAS_PEDIDO), ['nombre', 'celular', 'ciudad', 'direccion', 'adulto', 'privacidad']);
});

test('un valor ausente cuenta como vacío', () => {
  assert.notEqual(errorCampo('nombre', undefined), '');
  assert.notEqual(errorCampo('celular', null), '');
});
