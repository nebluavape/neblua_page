// Tests de los helpers de formato compartidos (js/comun/formato.js).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  nombreProducto,
  puffsCorto,
  puffsTexto,
  normalizarCelular,
  fechaHoraColombia,
  slugProducto,
} from '../js/comun/formato.js';
import { DEFAULT_CATALOG, DEFAULT_BULK } from '../netlify/functions/catalog-defaults.mjs';

describe('nombreProducto', () => {
  const casos = [
    // [marca, modelo, esperado]
    ['LOST MARY', 'MO5000', { marca: 'LOST MARY', modelo: 'MO5000', completo: 'LOST MARY MO5000' }],
    ['LOST MARY', 'OS5000', { marca: 'LOST MARY', modelo: 'OS5000', completo: 'LOST MARY OS5000' }],
    ['SNOOPY', 'Snoopysmoke 15K', { marca: '', modelo: 'Snoopysmoke 15K', completo: 'Snoopysmoke 15K' }],
    ['SPACE MAX', 'BX8000 NOVA', { marca: 'SPACE MAX', modelo: 'BX8000 NOVA', completo: 'SPACE MAX BX8000 NOVA' }],
    ['EBCREATE', 'BC PRO 2026', { marca: 'EBCREATE', modelo: 'BC PRO 2026', completo: 'EBCREATE BC PRO 2026' }],
    [
      'LOST ANGEL',
      'MATE KIT 50K',
      { marca: 'LOST ANGEL', modelo: 'MATE KIT 50K', completo: 'LOST ANGEL MATE KIT 50K' },
    ],
    ['DEATH ROW', 'Death Row 5000', { marca: 'DEATH ROW', modelo: '5000', completo: 'DEATH ROW 5000' }],
    [
      'BUGATTI',
      'Spaceship 17000',
      { marca: 'BUGATTI', modelo: 'Spaceship 17000', completo: 'BUGATTI Spaceship 17000' },
    ],
    ['BANG', 'Leader 32000', { marca: 'BANG', modelo: 'Leader 32000', completo: 'BANG Leader 32000' }],
  ];
  for (const [marca, modelo, esperado] of casos)
    test(`${marca} + ${modelo}`, () => assert.deepEqual(nombreProducto(marca, modelo), esperado));

  test('cubre todas las referencias del catálogo actual', () => {
    const conocidas = new Set(casos.map(([m, mo]) => m + '|' + mo));
    for (const p of [...DEFAULT_CATALOG, ...DEFAULT_BULK])
      assert.ok(conocidas.has(p.brand + '|' + p.model), p.brand + ' ' + p.model);
  });

  test('la marca seguida del final del modelo cuenta como incluida', () => {
    assert.deepEqual(nombreProducto('BANG', 'bang'), { marca: '', modelo: 'bang', completo: 'bang' });
  });

  test('sin distinguir mayúsculas y con espacios extra', () => {
    assert.deepEqual(nombreProducto('  Death Row ', 'DEATH ROW   5000 '), {
      marca: 'Death Row',
      modelo: '5000',
      completo: 'Death Row 5000',
    });
  });

  test('no quita la marca si aparece en medio del modelo', () => {
    assert.deepEqual(nombreProducto('MAX', 'Space MAX 1'), {
      marca: 'MAX',
      modelo: 'Space MAX 1',
      completo: 'MAX Space MAX 1',
    });
  });

  test('valores vacíos o ausentes', () => {
    assert.deepEqual(nombreProducto('', 'MO5000'), { marca: '', modelo: 'MO5000', completo: 'MO5000' });
    assert.deepEqual(nombreProducto('LOST MARY', ''), { marca: 'LOST MARY', modelo: '', completo: 'LOST MARY' });
    assert.deepEqual(nombreProducto(undefined, null), { marca: '', modelo: '', completo: '' });
  });
});

describe('puffsCorto', () => {
  const casos = [
    [17000, '17K'],
    [5000, '5K'],
    [32000, '32K'],
    [50000, '50K'],
    [1500, '1,5K'],
    [12345, '12,3K'],
    [1999, '2K'],
    [999, '999'],
    [0, '0'],
    ['17.000 puffs', '17K'],
    ['5.000 puffs', '5K'],
    ['15.000 puffs', '15K'],
    ['8.000 puffs', '8K'],
    ['40.000 puffs', '40K'],
    ['50.000 puffs', '50K'],
    ['32.000 puffs', '32K'],
    ['17000', '17K'],
    ['1.500', '1,5K'],
    ['800 puffs', '800'],
    ['15K', '15K'],
    ['1,5K puffs', '1,5K'],
  ];
  for (const [valor, esperado] of casos)
    test(`${JSON.stringify(valor)} → ${esperado}`, () => assert.equal(puffsCorto(valor), esperado));

  test('cubre los puffs del catálogo actual', () => {
    for (const p of [...DEFAULT_CATALOG, ...DEFAULT_BULK]) assert.match(puffsCorto(p.puffs), /^\d+K$/, p.puffs);
  });

  for (const malo of ['', 'muchos', 'puffs', '1.5', '-5000', -5000, NaN, Infinity, null, undefined, {}, '12 34'])
    test(`no interpretable: ${String(malo)}`, () => assert.equal(puffsCorto(malo), ''));
});

describe('puffsTexto', () => {
  test('agrega "puffs" al formato corto', () => {
    assert.equal(puffsTexto('5.000 puffs'), '5K puffs');
    assert.equal(puffsTexto(17000), '17K puffs');
  });
  test('si no se puede interpretar, devuelve el texto original', () => {
    assert.equal(puffsTexto('Recargable'), 'Recargable');
    assert.equal(puffsTexto(''), '');
    assert.equal(puffsTexto(null), '');
  });
});

describe('normalizarCelular', () => {
  const validos = [
    ['3001234567', '3001234567'],
    ['300 123 4567', '3001234567'],
    ['300-123-4567', '3001234567'],
    ['+57 300 123 4567', '3001234567'],
    ['+573001234567', '3001234567'],
    ['57 300 123 4567', '3001234567'],
    ['573001234567', '3001234567'],
    [' 315-000-1111 ', '3150001111'],
  ];
  for (const [valor, esperado] of validos)
    test(`${valor} → ${esperado}`, () => assert.equal(normalizarCelular(valor), esperado));

  for (const malo of [
    '',
    '2001234567',
    '300123456',
    '30012345678',
    '+58 300 123 4567',
    '0573001234567',
    '300.123.4567',
    '(300) 123 4567',
    '3OO1234567',
    '57 57 300 123 4567',
    null,
    3001234567,
  ])
    test(`inválido: ${String(malo)}`, () => assert.equal(normalizarCelular(malo), ''));
});

describe('fechaHoraColombia', () => {
  test('muestra la fecha en hora de Colombia (UTC−5)', () => {
    assert.equal(fechaHoraColombia('2026-10-27T20:05:00.000Z'), 'martes, 27 de octubre, 3:05 p. m.');
    assert.equal(fechaHoraColombia('2026-10-27T03:00:00Z'), 'lunes, 26 de octubre, 10:00 p. m.');
  });
  test('valores no interpretables → ""', () => {
    for (const malo of ['', 'mañana', null, undefined, {}]) assert.equal(fechaHoraColombia(malo), '', String(malo));
  });
});

describe('slugProducto', () => {
  test('marca y modelo en kebab, minúsculas y sin tildes', () => {
    assert.equal(slugProducto('LOST MARY', 'MO5000'), 'lost-mary-mo5000');
    assert.equal(slugProducto('SPACE MAX', 'BX8000 NOVA'), 'space-max-bx8000-nova');
    assert.equal(slugProducto('Ébano', 'Ácida Ñ'), 'ebano-acida-n');
  });
  test('no repite la marca si el modelo ya la incluye (misma regla que nombreProducto)', () => {
    assert.equal(slugProducto('SNOOPY', 'Snoopysmoke 15K'), 'snoopysmoke-15k');
    assert.equal(slugProducto('DEATH ROW', 'Death Row 5000'), 'death-row-5000');
  });
  test('símbolos, espacios dobles y guiones en los extremos', () => {
    assert.equal(slugProducto('A&B', '  X  --  Y  '), 'a-b-x-y');
    assert.equal(slugProducto('', 'Solo Modelo!'), 'solo-modelo');
    assert.equal(slugProducto('', ''), '');
    assert.equal(slugProducto(null, undefined), '');
  });
  test('todos los productos por defecto tienen un slug único y no vacío', () => {
    for (const lista of [DEFAULT_CATALOG, DEFAULT_BULK]) {
      const slugs = lista.map((p) => slugProducto(p.brand, p.model));
      assert.ok(
        slugs.every((s) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s)),
        slugs.join(', '),
      );
      assert.equal(new Set(slugs).size, slugs.length);
    }
  });
});
