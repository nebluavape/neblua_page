// Métricas del Resumen: cálculo en el servidor (netlify/functions/lib/metricas.mjs) y presentación del panel
// (js/admin/metricas.js). Lo que recibe cada rol se prueba también en ops.test.mjs (view=dashboard).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { calcularMetricas, mesAnterior, porVencerHoy, ventasPorDia } from '../netlify/functions/lib/metricas.mjs';
import { barrasVentas, proporcion, textoVariacion } from '../js/admin/metricas.js';

const item = (marca, modelo, sabor, cantidad, subtotal, costo = 1000, modo = 'normal') => ({
  marca,
  modelo,
  sabor,
  modo,
  cantidad,
  subtotal,
  costo,
});
const pedido = (numero, estado, total, creadoEn, extra = {}) => ({
  numero,
  estado,
  total,
  creadoEn,
  expiraEn: '2026-11-30T12:00:00.000Z',
  items: [item('LOST MARY', 'MO5000', 'Gami', 1, total)],
  pago: { metodo: ['pago_confirmado', 'enviado', 'entregado'].includes(estado) ? 'nequi' : null },
  ...extra,
});

describe('mesAnterior', () => {
  test('resta un mes y cruza el año en enero', () => {
    assert.equal(mesAnterior('2026-11'), '2026-10');
    assert.equal(mesAnterior('2026-01'), '2025-12');
    assert.equal(mesAnterior('2026-03'), '2026-02');
  });
});

describe('ventasPorDia', () => {
  test('un día por cada día del mes, también en febrero bisiesto', () => {
    assert.equal(ventasPorDia([], '2026-11').length, 30);
    assert.equal(ventasPorDia([], '2028-02').length, 29);
    assert.deepEqual(ventasPorDia([], '2026-11')[0], { dia: 1, total: 0, pedidos: 0 });
  });

  test('suma solo lo vendido y usa el día en hora de Colombia', () => {
    const dias = ventasPorDia(
      [
        pedido('A', 'pago_confirmado', 30000, '2026-11-05T15:00:00.000Z'),
        pedido('B', 'entregado', 20000, '2026-11-05T20:00:00.000Z'),
        // 02:00 UTC del 6 son las 21:00 del 5 en Colombia.
        pedido('C', 'enviado', 10000, '2026-11-06T02:00:00.000Z'),
        pedido('D', 'pendiente_pago', 99000, '2026-11-05T15:00:00.000Z'),
        pedido('E', 'cancelado', 99000, '2026-11-05T15:00:00.000Z'),
        pedido('F', 'expirado', 99000, '2026-11-05T15:00:00.000Z'),
      ],
      '2026-11',
    );
    assert.deepEqual(dias[4], { dia: 5, total: 60000, pedidos: 3 });
    assert.deepEqual(dias[5], { dia: 6, total: 0, pedidos: 0 });
  });

  test('ignora pedidos de otro mes en hora de Colombia, sin fecha o con total inválido', () => {
    const dias = ventasPorDia(
      [
        // 03:00 UTC del 1 de noviembre aún es 31 de octubre en Colombia.
        pedido('A', 'pago_confirmado', 30000, '2026-11-01T03:00:00.000Z'),
        pedido('B', 'pago_confirmado', 30000, 'no-es-fecha'),
        pedido('C', 'pago_confirmado', 30000, undefined),
        pedido('D', 'pago_confirmado', 'x', '2026-11-02T15:00:00.000Z'),
      ],
      '2026-11',
    );
    assert.equal(
      dias.reduce((s, d) => s + d.total, 0),
      0,
    );
    assert.equal(dias[1].pedidos, 1);
  });
});

describe('porVencerHoy', () => {
  // 10:00 del 12 de noviembre en Colombia.
  const ahora = new Date('2026-11-12T15:00:00.000Z');
  const pendiente = (numero, expiraEn, estado = 'pendiente_pago') => ({ numero, estado, total: 5000, expiraEn });

  test('solo pendientes que vencen entre ahora y el fin del día en Colombia, el más próximo primero', () => {
    const lista = porVencerHoy(
      [
        pendiente('TARDE', '2026-11-13T04:59:00.000Z'), // 23:59 del 12 en Colombia: entra.
        pendiente('PRONTO', '2026-11-12T16:00:00.000Z'),
        pendiente('MANANA', '2026-11-13T05:00:00.000Z'), // 00:00 del 13: no entra.
        pendiente('VENCIDO', '2026-11-12T14:00:00.000Z'),
        pendiente('PAGADO', '2026-11-12T16:00:00.000Z', 'pago_confirmado'),
        pendiente('SINFECHA', undefined),
      ],
      ahora,
    );
    assert.deepEqual(
      lista.map((p) => p.numero),
      ['PRONTO', 'TARDE'],
    );
    assert.deepEqual(Object.keys(lista[0]).sort(), ['expiraEn', 'numero', 'total']);
  });

  test('cerca de medianoche UTC usa el día de Colombia, no el de UTC', () => {
    // 02:00 UTC del 13 = 21:00 del 12 en Colombia: el día sigue siendo el 12.
    const noche = new Date('2026-11-13T02:00:00.000Z');
    const lista = porVencerHoy(
      [pendiente('A', '2026-11-13T04:00:00.000Z'), pendiente('B', '2026-11-13T06:00:00.000Z')],
      noche,
    );
    assert.deepEqual(
      lista.map((p) => p.numero),
      ['A'],
    );
  });
});

describe('calcularMetricas por rol', () => {
  const ahora = new Date('2026-11-12T15:00:00.000Z');
  const pedidos = [
    pedido('A', 'pago_confirmado', 40000, '2026-11-03T15:00:00.000Z', {
      items: [item('LOST MARY', 'MO5000', 'Gami', 2, 40000, 12000)],
    }),
    pedido('B', 'entregado', 60000, '2026-11-04T15:00:00.000Z', {
      pago: { metodo: 'breb' },
      items: [
        item('LOST MARY', 'MO5000', 'Pure', 1, 20000, 12000),
        item('ELFBAR', 'BC10000', 'Mango', 2, 40000, 15000, 'bulk'),
      ],
    }),
    pedido('C', 'pendiente_pago', 15000, '2026-11-12T13:00:00.000Z', { expiraEn: '2026-11-12T20:00:00.000Z' }),
    pedido('D', 'cancelado', 90000, '2026-11-05T15:00:00.000Z'),
  ];
  const anteriores = [pedido('Z', 'entregado', 80000, '2026-10-10T15:00:00.000Z')];
  const gastos = [
    { date: '2026-11-02', amount: 5000 },
    { date: '2026-10-30', amount: 70000 },
  ];
  const base = { pedidos, anteriores, gastos, mes: '2026-11', ahora };

  test('encargado, rol desconocido o ausente: objeto vacío', () => {
    for (const rol of ['encargado', 'otro', '', undefined, null, 'Principal']) {
      assert.deepEqual(calcularMetricas({ ...base, rol }), {}, String(rol));
    }
  });

  test('respaldo: solo métodos de pago y pedidos por vencer', () => {
    const m = calcularMetricas({ ...base, rol: 'respaldo' });
    assert.deepEqual(Object.keys(m).sort(), ['metodos', 'porVencer']);
    assert.deepEqual(m.metodos, { nequi: 40000, breb: 60000, pedidosNequi: 1, pedidosBreb: 1 });
    assert.deepEqual(
      m.porVencer.map((p) => p.numero),
      ['C'],
    );
  });

  test('principal: ventas, variación, días, tops y rentabilidad cuadran con los pedidos', () => {
    const m = calcularMetricas({ ...base, rol: 'principal' });
    assert.deepEqual(m.ventas, { total: 100000, pedidos: 2, ticket: 50000, anterior: 80000, variacion: 25 });
    assert.equal(m.dias.length, 30);
    assert.equal(m.dias[2].total, 40000);
    assert.equal(m.dias[3].total, 60000);
    // MO5000 suma Gami y Pure (3 unidades); BC10000, 2.
    assert.deepEqual(m.topReferencias, [
      { marca: 'LOST MARY', modelo: 'MO5000', unidades: 3, total: 60000 },
      { marca: 'ELFBAR', modelo: 'BC10000', unidades: 2, total: 40000 },
    ]);
    assert.equal(m.topSabores.length, 3);
    assert.deepEqual(m.topSabores[0], {
      marca: 'LOST MARY',
      modelo: 'MO5000',
      sabor: 'Gami',
      unidades: 2,
      total: 40000,
    });
    // Costos: 2×12000 + 1×12000 + 2×15000 = 66000; gastos solo del mes: 5000.
    assert.deepEqual(m.rentabilidad, { costos: 66000, gastos: 5000, utilidad: 29000, margen: 29 });
  });

  test('sin ventas el mes anterior la variación es null y sin ventas el ticket es 0', () => {
    const m = calcularMetricas({ pedidos: [], anteriores: [], gastos: [], mes: '2026-11', rol: 'principal', ahora });
    assert.deepEqual(m.ventas, { total: 0, pedidos: 0, ticket: 0, anterior: 0, variacion: null });
    assert.deepEqual(m.topReferencias, []);
    assert.deepEqual(m.porVencer, []);
    assert.equal(m.rentabilidad.margen, 0);
  });

  test('el top se corta en 5 y desempata por total', () => {
    const muchos = Array.from({ length: 7 }, (_, i) =>
      pedido('P' + i, 'entregado', 1000 * (i + 1), '2026-11-03T15:00:00.000Z', {
        items: [item('MARCA', 'M' + i, 'S', 1, 1000 * (i + 1))],
      }),
    );
    const m = calcularMetricas({ pedidos: muchos, mes: '2026-11', rol: 'principal', ahora });
    assert.equal(m.topReferencias.length, 5);
    assert.equal(m.topReferencias[0].modelo, 'M6');
  });
});

describe('presentación del panel (js/admin/metricas.js)', () => {
  test('textoVariacion con signo, coma decimal y sin mes anterior', () => {
    assert.equal(textoVariacion(25), '+25 % frente al mes anterior');
    assert.equal(textoVariacion(-12.5), '-12,5 % frente al mes anterior');
    assert.equal(textoVariacion(0), '0 % frente al mes anterior');
    assert.equal(textoVariacion(null), 'Sin ventas el mes anterior');
    assert.equal(textoVariacion(undefined), 'Sin ventas el mes anterior');
  });

  test('barrasVentas escala respecto al mejor día y tolera datos ausentes', () => {
    const b = barrasVentas([
      { dia: 1, total: 0 },
      { dia: 2, total: 50000 },
      { dia: 3, total: 100000 },
    ]);
    assert.deepEqual(
      b.map((d) => d.altura),
      [0, 50, 100],
    );
    assert.equal(b[1].dia, 2);
    assert.deepEqual(
      barrasVentas([{ dia: 1, total: 0 }]).map((d) => d.altura),
      [0],
    );
    assert.deepEqual(barrasVentas(undefined), []);
    assert.deepEqual(barrasVentas(null), []);
  });

  test('proporcion redondea y no divide por cero', () => {
    assert.equal(proporcion(40000, 100000), 40);
    assert.equal(proporcion(1, 3), 33);
    assert.equal(proporcion(0, 0), 0);
    assert.equal(proporcion(5, -1), 0);
  });
});
