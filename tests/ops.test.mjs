// Tests del servidor del panel (checkpoint 1C): plantillas, carga masiva de stock, precios,
// reportes, acciones por rol y límite de pedidos por IP. Usan un almacén falso en memoria.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { ALMACENES } from '../netlify/functions/lib/contexto.mjs';
import { formatoCOP, rellenarPlantilla, mensajesPedido } from '../netlify/functions/lib/plantillas.mjs';
import { parsearCSV } from '../netlify/functions/lib/csv.mjs';
import { ajustarVarios, leerInventario, validarCargaStock } from '../netlify/functions/lib/inventario.mjs';
import { calcularReporte } from '../netlify/functions/lib/reportes.mjs';
import { cambiosCatalogo } from '../netlify/functions/lib/catalogo.mjs';
import { accionesPermitidas, vistaPedido } from '../netlify/functions/lib/pedidos.mjs';
import { listarAuditoria } from '../netlify/functions/lib/auditoria.mjs';
import { vistaGet, accion } from '../netlify/functions/ops.mjs';
import { limitePedidosPorHora } from '../netlify/functions/orders.mjs';

// ---------- Almacén falso con semántica real de onlyIfMatch / onlyIfNew ----------
function crearAlmacenes() {
  const datos = new Map();
  let version = 0;
  const fallos = { escrituras: 0 };
  let escrituras = 0;
  const store = (nombre) => {
    if (!datos.has(nombre)) datos.set(nombre, new Map());
    const m = datos.get(nombre);
    const parse = (e, type) => (type === 'json' ? JSON.parse(e.texto) : e.texto);
    return {
      async getWithMetadata(key, { type } = {}) {
        const e = m.get(key);
        return e ? { data: parse(e, type), etag: e.etag, metadata: {} } : null;
      },
      async get(key, { type } = {}) {
        const e = m.get(key);
        return e ? parse(e, type) : null;
      },
      async set(key, valor) {
        m.set(key, { texto: String(valor), etag: `"v${++version}"` });
      },
      async setJSON(key, valor, opts = {}) {
        escrituras++;
        if ((opts.onlyIfMatch || opts.onlyIfNew) && fallos.escrituras > 0) {
          fallos.escrituras--;
          return { modified: false };
        }
        const e = m.get(key);
        if (opts.onlyIfNew && e) return { modified: false };
        if (opts.onlyIfMatch && (!e || e.etag !== opts.onlyIfMatch)) return { modified: false };
        const etag = `"v${++version}"`;
        m.set(key, { texto: JSON.stringify(valor), etag });
        return { modified: true, etag };
      },
      async list({ prefix = '' } = {}) {
        return { blobs: [...m].filter(([k]) => k.startsWith(prefix)).map(([key, e]) => ({ key, etag: e.etag })) };
      },
    };
  };
  const leer = (nombre, key) => {
    const e = datos.get(nombre)?.get(key);
    return e ? JSON.parse(e.texto) : null;
  };
  const ctx = { store, esperar: async () => {}, env: {} };
  return { ctx, store, leer, fallos, escrituras: () => escrituras };
}

const k = (id, sabor) => JSON.stringify([id, sabor]);
const CATALOGO = () => ({
  catalog: [
    {
      id: 'mo',
      brand: 'LOST MARY',
      model: 'MO5000',
      price: 31000,
      cost: 20000,
      flavors: ['Gami', 'Pure', 'Fresa, Kiwi'],
      status: 'publicado',
      order: 1,
    },
    { id: 'viejo', brand: 'X', model: 'Agotado', price: 10000, cost: 5000, flavors: ['A'], status: 'agotado' },
  ],
  cards: [
    {
      id: 'os5',
      brand: 'LOST MARY',
      model: 'OS5000',
      price: 25000,
      cost: 15000,
      flavors: ['Mango', 'Lima'],
      status: 'publicado',
    },
  ],
});
const AJUSTES = {
  nequi: { llave: 'NEQUI-PRUEBA', titular: 'Titular Prueba' },
  breb: { llave: '', titular: '' },
  umbralReservas: 4,
  plantillas: {
    datosPago: 'Pedido {numero}. Total: {total}. Nequi: {nequi}. Bre-B: {breb}. Titular: {titular}.',
    despacho: '{numero} con {transportadora}, guía {guia}.',
  },
};

const MES = new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 7);
const AAMMDD = MES.slice(2, 4) + MES.slice(5, 7) + '01';
const num = (sufijo) => `NV-${AAMMDD}-${sufijo}`;

function pedido(sufijo, estado, extra = {}) {
  return {
    numero: num(sufijo),
    creadoEn: `${MES}-01T15:00:00.000Z`,
    expiraEn: `${MES}-02T15:00:00.000Z`,
    estado,
    cliente: { nombre: 'Cliente Prueba', celular: '3000000000', ciudad: 'Guacarí', direccion: 'Calle 1 # 2-3' },
    items: [
      {
        id: 'mo',
        marca: 'LOST MARY',
        modelo: 'MO5000',
        sabor: 'Gami',
        modo: 'normal',
        cantidad: 2,
        precio: 22000,
        subtotal: 44000,
        costo: 20000,
      },
    ],
    total: 44000,
    unidades: 2,
    stock: estado === 'pendiente_pago' ? 'reservado' : 'consumido',
    pago: { metodo: estado === 'pendiente_pago' ? null : 'nequi', confirmadoPor: null, confirmadoEn: null },
    envio: { transportadora: 'Transportadora X', guia: 'G-1', enviadoEn: null, entregadoEn: null },
    historial: [],
    comprobanteV25: null,
    ...extra,
  };
}

async function preparar({ pedidos = [], stock = {}, reservas = {}, gastos = [] } = {}) {
  const a = crearAlmacenes();
  await a.store(ALMACENES.siteConfig).setJSON('site-v23', CATALOGO());
  await a.store(ALMACENES.inventario).setJSON('inventario', { stock, reservas, movimientos: [] });
  await a.store(ALMACENES.ajustes).setJSON('ajustes', AJUSTES);
  await a.store('neblua-finance-v30').setJSON('state', { expenses: gastos, audit: [] });
  for (const p of pedidos) {
    const [, aa, mm] = /^NV-(\d{2})(\d{2})/.exec(p.numero);
    await a.store(ALMACENES.pedidos).setJSON(`pedidos/20${aa}-${mm}/${p.numero}`, p);
  }
  return a;
}
const url = (q) => new URL('http://localhost/.netlify/functions/ops?' + q);

// ---------- plantillas ----------
describe('plantillas de WhatsApp', () => {
  test('formatoCOP usa punto de miles y signo $', () => {
    assert.equal(formatoCOP(44000), '$44.000');
    assert.equal(formatoCOP(1234567), '$1.234.567');
    assert.equal(formatoCOP(0), '$0');
  });

  test('rellenarPlantilla reemplaza todas las apariciones y deja intactas las desconocidas', () => {
    assert.equal(rellenarPlantilla('{a}-{a} {x}', { a: '1' }), '1-1 {x}');
  });

  test('rellenarPlantilla no interpreta patrones especiales de replace', () => {
    assert.equal(rellenarPlantilla('{a}', { a: '$& $1' }), '$& $1');
  });

  test('datosPago: total formateado, celular con 57 y llave vacía como (no configurada)', () => {
    const m = mensajesPedido(pedido('AAAAAA', 'pendiente_pago'), AJUSTES, 'principal');
    assert.equal(m.datosPago.celular, '573000000000');
    assert.equal(
      m.datosPago.texto,
      `Pedido ${num('AAAAAA')}. Total: $44.000. Nequi: NEQUI-PRUEBA. Bre-B: (no configurada). Titular: Titular Prueba.`,
    );
    assert.equal(m.despacho, undefined);
  });

  test('titular: si falta el de Nequi usa el de Bre-B', () => {
    const ajustes = { ...AJUSTES, nequi: { llave: '', titular: '' }, breb: { llave: 'B', titular: 'Otra' } };
    const m = mensajesPedido(pedido('AAAAAA', 'pendiente_pago'), ajustes, 'respaldo');
    assert.match(m.datosPago.texto, /Titular: Otra\./);
    assert.match(m.datosPago.texto, /Nequi: \(no configurada\)/);
  });

  test('el encargado nunca recibe datos de pago', () => {
    const m = mensajesPedido(pedido('AAAAAA', 'pendiente_pago'), AJUSTES, 'encargado');
    assert.deepEqual(m, {});
  });

  test('datosPago solo en pendiente_pago', () => {
    assert.deepEqual(mensajesPedido(pedido('AAAAAA', 'pago_confirmado'), AJUSTES, 'principal'), {});
  });

  test('despacho para todos los roles solo en enviado', () => {
    for (const rol of ['principal', 'respaldo', 'encargado']) {
      const m = mensajesPedido(pedido('AAAAAA', 'enviado'), AJUSTES, rol);
      assert.deepEqual(m, {
        despacho: { celular: '573000000000', texto: `${num('AAAAAA')} con Transportadora X, guía G-1.` },
      });
    }
  });

  test('sin celular válido no hay mensaje', () => {
    const p = pedido('AAAAAA', 'enviado', {
      cliente: { nombre: 'X', celular: '12', ciudad: 'C', direccion: 'D' },
    });
    assert.deepEqual(mensajesPedido(p, AJUSTES, 'principal'), {});
  });
});

// ---------- CSV ----------
describe('parsearCSV', () => {
  test('separador coma; el encabezado se devuelve como una fila más (lo quita ops)', () => {
    const r = parsearCSV('id,sabor,cantidad\nmo,Gami,5\nos5,Mango,3\n');
    assert.deepEqual(r, [
      { fila: 1, campos: ['id', 'sabor', 'cantidad'] },
      { fila: 2, campos: ['mo', 'Gami', '5'] },
      { fila: 3, campos: ['os5', 'Mango', '3'] },
    ]);
  });

  test('separador punto y coma sin encabezado y CRLF', () => {
    const r = parsearCSV('mo;Gami;5\r\nos5;Mango;3');
    assert.deepEqual(r, [
      { fila: 1, campos: ['mo', 'Gami', '5'] },
      { fila: 2, campos: ['os5', 'Mango', '3'] },
    ]);
  });

  test('campos entre comillas con coma y comillas escapadas', () => {
    const r = parsearCSV('mo,"Fresa, Kiwi",4\nmo,"Dice ""hola""",1');
    assert.deepEqual(r[0].campos, ['mo', 'Fresa, Kiwi', '4']);
    assert.deepEqual(r[1].campos, ['mo', 'Dice "hola"', '1']);
  });

  test('ignora BOM, líneas vacías y espacios alrededor', () => {
    const r = parsearCSV('\uFEFFid;sabor;cantidad\n\n mo ; Gami ; 5 \n');
    assert.deepEqual(r, [
      { fila: 1, campos: ['id', 'sabor', 'cantidad'] },
      { fila: 3, campos: ['mo', 'Gami', '5'] },
    ]);
  });

  test('punto y coma con sabor que tiene coma', () => {
    assert.deepEqual(parsearCSV('mo;Fresa, Kiwi;2')[0].campos, ['mo', 'Fresa, Kiwi', '2']);
  });
});

// ---------- carga masiva de stock ----------
describe('validarCargaStock y ajustarVarios', () => {
  const catalogos = { normal: CATALOGO().catalog, bulk: CATALOGO().cards };

  test('acepta filas de ambos catálogos', () => {
    const r = validarCargaStock(
      [
        { fila: 1, id: 'mo', sabor: 'Gami', cantidad: '5' },
        { fila: 2, id: 'os5', sabor: 'Lima', cantidad: 0 },
      ],
      catalogos,
      'ajuste',
    );
    assert.deepEqual(r.errores, []);
    assert.deepEqual(r.filas, [
      { key: k('mo', 'Gami'), id: 'mo', sabor: 'Gami', cantidad: 5 },
      { key: k('os5', 'Lima'), id: 'os5', sabor: 'Lima', cantidad: 0 },
    ]);
  });

  test('reporta cada fila inválida', () => {
    const r = validarCargaStock(
      [
        { fila: 1, id: 'nada', sabor: 'Gami', cantidad: 1 },
        { fila: 2, id: 'mo', sabor: 'Mango', cantidad: 1 },
        { fila: 3, id: 'mo', sabor: 'Gami', cantidad: -1 },
        { fila: 4, id: 'mo', sabor: 'Pure', cantidad: 1.5 },
        { fila: 5, id: 'mo', sabor: 'Pure', cantidad: 2 },
        { fila: 6, id: 'mo', sabor: 'Pure', cantidad: 3 },
      ],
      catalogos,
      'ajuste',
    );
    assert.deepEqual(
      r.errores.map((e) => e.fila),
      [1, 2, 3, 4, 6],
    );
  });

  test('entrada exige al menos 1 unidad', () => {
    const r = validarCargaStock([{ fila: 1, id: 'mo', sabor: 'Gami', cantidad: 0 }], catalogos, 'entrada');
    assert.equal(r.errores.length, 1);
  });

  test('ajustarVarios aplica todo en una sola escritura con movimientos', async () => {
    const a = await preparar({ stock: { [k('mo', 'Gami')]: 2 } });
    const antes = a.escrituras();
    const r = await ajustarVarios(
      [
        { key: k('mo', 'Gami'), cantidad: 3 },
        { key: k('os5', 'Mango'), cantidad: 4 },
      ],
      'entrada',
      'principal',
      'carga',
      a.ctx,
    );
    assert.equal(r.ok, true);
    assert.equal(a.escrituras() - antes, 1);
    assert.deepEqual(r.cambios, [
      { key: k('mo', 'Gami'), antes: 2, despues: 5 },
      { key: k('os5', 'Mango'), antes: 0, despues: 4 },
    ]);
    const inv = await leerInventario(a.ctx);
    assert.equal(inv.stock[k('os5', 'Mango')], 4);
    assert.equal(inv.movimientos.length, 2);
  });
});

// ---------- acciones por rol ----------
describe('accionesPermitidas', () => {
  test('derivadas de la tabla de transiciones', () => {
    assert.deepEqual(accionesPermitidas('pendiente_pago', 'principal'), ['pago_confirmado', 'cancelado']);
    assert.deepEqual(accionesPermitidas('pendiente_pago', 'encargado'), []);
    assert.deepEqual(accionesPermitidas('pago_confirmado', 'respaldo'), ['enviado']);
    assert.deepEqual(accionesPermitidas('pago_confirmado', 'principal'), ['enviado', 'cancelado']);
    assert.deepEqual(accionesPermitidas('enviado', 'encargado'), ['entregado']);
    assert.deepEqual(accionesPermitidas('entregado', 'principal'), []);
    assert.deepEqual(accionesPermitidas('pendiente_pago', 'sistema'), []);
  });

  test('vistaPedido del encargado quita la referencia al comprobante V25', () => {
    const v = vistaPedido(pedido('AAAAAA', 'enviado', { comprobanteV25: 'x' }), 'encargado');
    assert.equal('comprobanteV25' in v, false);
  });
});

// ---------- reportes ----------
describe('calcularReporte', () => {
  const pedidos = [
    pedido('A00001', 'pago_confirmado'),
    pedido('A00002', 'entregado', { pago: { metodo: 'breb' } }),
    pedido('A00003', 'pendiente_pago'),
    pedido('A00004', 'cancelado'),
    pedido('A00005', 'enviado', {
      total: 50000,
      items: [
        {
          id: 'os5',
          marca: 'LOST MARY',
          modelo: 'OS5000',
          sabor: 'Mango',
          modo: 'bulk',
          cantidad: 5,
          precio: 10000,
          subtotal: 50000,
          costo: 6000,
        },
      ],
    }),
  ];
  const gastos = [
    { date: `${MES}-05`, amount: 10000 },
    { date: '2000-01-05', amount: 99999 },
  ];

  test('principal: ventas por método, pendientes, productos y utilidad', () => {
    const r = calcularReporte(pedidos, gastos, MES, 'principal');
    assert.equal(r.month, MES);
    assert.equal(r.pedidos, 5);
    assert.equal(r.porEstado.pago_confirmado, 1);
    assert.equal(r.porEstado.expirado, 0);
    assert.deepEqual(r.ventas, { total: 138000, nequi: 94000, breb: 44000, pedidosNequi: 2, pedidosBreb: 1 });
    assert.deepEqual(r.pendientes, { pedidos: 1, total: 44000 });
    assert.equal(r.gastos, 10000);
    assert.deepEqual(r.productos, [
      { marca: 'LOST MARY', modelo: 'OS5000', sabor: 'Mango', modo: 'bulk', unidades: 5, total: 50000 },
      { marca: 'LOST MARY', modelo: 'MO5000', sabor: 'Gami', modo: 'normal', unidades: 4, total: 88000 },
    ]);
    assert.equal(r.costos, 2 * 2 * 20000 + 5 * 6000);
    assert.equal(r.utilidad, 138000 - 110000 - 10000);
    assert.equal(r.margen, Math.round((18000 / 138000) * 10000) / 100);
  });

  test('respaldo no recibe costos, utilidad ni margen', () => {
    const r = calcularReporte(pedidos, gastos, MES, 'respaldo');
    for (const campo of ['costos', 'utilidad', 'margen']) assert.equal(campo in r, false);
    assert.equal(JSON.stringify(r).includes('costo'), false);
  });

  test('mes sin ventas: margen 0', () => {
    const r = calcularReporte([], [], MES, 'principal');
    assert.equal(r.margen, 0);
    assert.deepEqual(r.productos, []);
  });
});

// ---------- cambios de catálogo para auditoría ----------
describe('cambiosCatalogo', () => {
  test('precios cambiados, productos agregados y quitados', () => {
    const antes = [
      { id: 'a', price: 1000 },
      { id: 'b', price: 2000 },
    ];
    const despues = [
      { id: 'a', price: 1500 },
      { id: 'c', price: 3000 },
    ];
    assert.deepEqual(cambiosCatalogo(antes, despues, 'normal'), [
      'precio: normal/a $1.000 → $1.500',
      'producto agregado: normal/c',
      'producto quitado: normal/b',
    ]);
  });
});

// ---------- vistas del panel ----------
describe('ops view=orders', () => {
  test('principal y respaldo reciben reservadas y umbralSuperado; el encargado no', async () => {
    const a = await preparar({
      pedidos: [pedido('AAAAAA', 'pendiente_pago'), pedido('BBBBBB', 'enviado')],
      reservas: { [num('AAAAAA')]: { items: [{ key: k('mo', 'Gami'), cantidad: 5 }], expiraEn: '2999-01-01' } },
    });
    for (const rol of ['principal', 'respaldo']) {
      const r = await vistaGet('orders', url('month=' + MES), rol, a.ctx);
      assert.equal(r.reservadas, 5);
      assert.equal(r.umbralSuperado, true);
      assert.equal(r.orders.length, 2);
    }
    const e = await vistaGet('orders', url('month=' + MES), 'encargado', a.ctx);
    assert.equal('reservadas' in e, false);
    assert.equal('umbralSuperado' in e, false);
    assert.deepEqual(
      e.orders.map((p) => p.estado),
      ['enviado'],
    );
    const texto = JSON.stringify(e);
    for (const campo of ['"total"', '"pago"', '"precio"', '"subtotal"', '"costo"'])
      assert.equal(texto.includes(campo), false, campo);
  });

  test('el respaldo nunca recibe costo', async () => {
    const a = await preparar({ pedidos: [pedido('AAAAAA', 'pago_confirmado')] });
    const r = await vistaGet('orders', url('month=' + MES), 'respaldo', a.ctx);
    assert.equal(JSON.stringify(r).includes('costo'), false);
    assert.equal(r.orders[0].total, 44000);
  });
});

describe('ops view=order', () => {
  test('principal en pendiente_pago: acciones y datosPago', async () => {
    const a = await preparar({ pedidos: [pedido('AAAAAA', 'pendiente_pago')] });
    const r = await vistaGet('order', url('numero=' + num('AAAAAA')), 'principal', a.ctx);
    assert.deepEqual(r.acciones, ['pago_confirmado', 'cancelado']);
    assert.equal(r.mensajes.datosPago.celular, '573000000000');
    assert.match(r.mensajes.datosPago.texto, /Total: \$44\.000/);
  });

  test('encargado en enviado: entregar y despacho, sin datos de pago ni llaves', async () => {
    const a = await preparar({ pedidos: [pedido('AAAAAA', 'enviado')] });
    const r = await vistaGet('order', url('numero=' + num('AAAAAA')), 'encargado', a.ctx);
    assert.deepEqual(r.acciones, ['entregado']);
    assert.ok(r.mensajes.despacho);
    const texto = JSON.stringify(r);
    for (const s of ['NEQUI-PRUEBA', '"total"', '"pago"', '"costo"', '"precio"', 'datosPago'])
      assert.equal(texto.includes(s), false, s);
  });

  test('encargado no ve pedidos pendientes', async () => {
    const a = await preparar({ pedidos: [pedido('AAAAAA', 'pendiente_pago')] });
    const r = await vistaGet('order', url('numero=' + num('AAAAAA')), 'encargado', a.ctx);
    assert.equal(r.status, 404);
  });
});

describe('ops view=configStatus', () => {
  test('solo el principal lo recibe (con blobs.etagNativo); respaldo y encargado 403', async () => {
    const a = await preparar({ pedidos: [] });
    const p = await vistaGet('configStatus', url(''), 'principal', a.ctx);
    assert.equal(typeof p.blobs?.etagNativo, 'boolean');
    for (const rol of ['respaldo', 'encargado', 'desconocido']) {
      const r = await vistaGet('configStatus', url(''), rol, a.ctx);
      assert.equal(r.status, 403, rol);
      assert.equal('blobs' in r || 'turnstile' in r, false, rol);
    }
  });
});

describe('ops view=reports', () => {
  const pedidos = [pedido('AAAAAA', 'pago_confirmado'), pedido('BBBBBB', 'pendiente_pago')];

  test('solo el principal ve reportes (con costos); respaldo y encargado 403 (ADR-027)', async () => {
    const a = await preparar({ pedidos, gastos: [{ date: `${MES}-02`, amount: 1000 }] });
    const p = await vistaGet('reports', url('month=' + MES), 'principal', a.ctx);
    assert.equal(p.report.ventas.total, 44000);
    assert.equal(p.report.gastos, 1000);
    assert.equal(p.report.costos, 40000);
    for (const rol of ['respaldo', 'encargado']) {
      const r = await vistaGet('reports', url('month=' + MES), rol, a.ctx);
      assert.equal(r.status, 403, rol);
      assert.equal('report' in r, false, rol);
    }
  });

  test('no lee el almacén V25', async () => {
    const a = await preparar({ pedidos });
    await a.store(ALMACENES.ordersV25).setJSON('state', {
      orders: [{ createdAt: `${MES}-01`, paymentStatus: 'verificado', amount: 999999, items: [] }],
    });
    const p = await vistaGet('reports', url('month=' + MES), 'principal', a.ctx);
    assert.equal(p.report.ventas.total, 44000);
  });
});

describe('ops view=dashboard: métricas por rol', () => {
  const pedidos = [
    pedido('AAAAAA', 'pago_confirmado'),
    pedido('BBBBBB', 'entregado', { pago: { metodo: 'breb' } }),
    pedido('CCCCCC', 'pendiente_pago'),
  ];
  const gastos = [{ date: `${MES}-02`, amount: 1000 }];
  // Claves que delatan dinero o pendientes de pago en cualquier nivel de la respuesta.
  const DINERO = ['total', 'ventas', 'metodos', 'nequi', 'breb', 'costos', 'gastos', 'utilidad', 'margen', 'ticket'];
  const PENDIENTES = ['porVencer', 'pendiente_pago', 'pendientes'];
  function claves(valor, acc = new Set()) {
    if (Array.isArray(valor)) for (const v of valor) claves(v, acc);
    else if (valor && typeof valor === 'object')
      for (const [k, v] of Object.entries(valor)) {
        acc.add(k);
        claves(v, acc);
      }
    return acc;
  }

  test('encargado: métricas vacías y ninguna clave de dinero ni de pendientes en toda la respuesta', async () => {
    const a = await preparar({ pedidos, gastos });
    const r = await vistaGet('dashboard', url('month=' + MES), 'encargado', a.ctx);
    assert.deepEqual(r.metricas, {});
    const presentes = claves(r);
    for (const k of [...DINERO, ...PENDIENTES]) assert.equal(presentes.has(k), false, `clave "${k}" para el encargado`);
  });

  test('respaldo: solo métodos de pago y pedidos por vencer, sin ventas, costos ni top', async () => {
    const a = await preparar({ pedidos, gastos });
    const r = await vistaGet('dashboard', url('month=' + MES), 'respaldo', a.ctx);
    assert.deepEqual(Object.keys(r.metricas).sort(), ['metodos', 'porVencer']);
    assert.deepEqual(r.metricas.metodos, { nequi: 44000, breb: 44000, pedidosNequi: 1, pedidosBreb: 1 });
    const presentes = claves(r);
    for (const k of [
      'ventas',
      'costos',
      'gastos',
      'utilidad',
      'margen',
      'ticket',
      'topReferencias',
      'topSabores',
      'dias',
    ])
      assert.equal(presentes.has(k), false, `clave "${k}" para el respaldo`);
  });

  test('principal: ventas, rentabilidad con gastos del mes y tops', async () => {
    const a = await preparar({ pedidos, gastos });
    const r = await vistaGet('dashboard', url('month=' + MES), 'principal', a.ctx);
    assert.equal(r.metricas.ventas.total, 88000);
    assert.equal(r.metricas.ventas.pedidos, 2);
    assert.equal(r.metricas.ventas.ticket, 44000);
    assert.deepEqual(r.metricas.rentabilidad, { costos: 80000, gastos: 1000, utilidad: 7000, margen: 7.95 });
    assert.equal(r.metricas.topReferencias[0].unidades, 4);
    assert.equal(r.metricas.dias.length > 27, true);
  });

  test('un rol desconocido no recibe métricas ni pendientes de pago', async () => {
    const a = await preparar({ pedidos, gastos });
    const r = await vistaGet('dashboard', url('month=' + MES), 'invitado', a.ctx);
    assert.deepEqual(r.metricas, {});
    assert.equal('pendiente_pago' in r.summary.porEstado, false);
  });
});

// ---------- acciones del panel ----------
describe('ops action=stockBulk', () => {
  test('solo el principal', async () => {
    const a = await preparar();
    for (const rol of ['respaldo', 'encargado']) {
      const r = await accion('stockBulk', { modo: 'ajuste', filas: [] }, rol, rol, a.ctx);
      assert.equal(r.status, 403);
    }
  });

  test('CSV válido: una escritura del inventario, cambios y auditoría', async () => {
    const a = await preparar({ stock: { [k('mo', 'Gami')]: 1 } });
    const r = await accion(
      'stockBulk',
      { modo: 'ajuste', csv: 'id;sabor;cantidad\nmo;Gami;7\nmo;"Fresa, Kiwi";2\nos5;Mango;9' },
      'principal',
      'principal',
      a.ctx,
    );
    assert.equal(r.aplicadas, 3);
    assert.deepEqual(r.cambios[0], { id: 'mo', sabor: 'Gami', antes: 1, despues: 7 });
    const inv = await leerInventario(a.ctx);
    assert.equal(inv.stock[k('mo', 'Fresa, Kiwi')], 2);
    assert.equal(inv.stock[k('os5', 'Mango')], 9);
    const eventos = await listarAuditoria(new Date().toISOString().slice(0, 7), a.ctx);
    assert.ok(eventos.some((e) => e.tipo === 'inventario' && /3 filas/.test(e.detalle)));
  });

  test('una fila inválida: 400 con errores y no se aplica nada', async () => {
    const a = await preparar({ stock: { [k('mo', 'Gami')]: 1 } });
    const antes = a.leer(ALMACENES.inventario, 'inventario');
    const r = await accion(
      'stockBulk',
      {
        modo: 'entrada',
        filas: [
          { id: 'mo', sabor: 'Gami', cantidad: 3 },
          { id: 'os5', sabor: 'Nada', cantidad: 2 },
        ],
      },
      'principal',
      'principal',
      a.ctx,
    );
    assert.equal(r.status, 400);
    assert.deepEqual(
      r.errores.map((e) => e.fila),
      [2],
    );
    assert.deepEqual(a.leer(ALMACENES.inventario, 'inventario'), antes);
  });

  test('modo inválido, sin filas y más de 500 filas', async () => {
    const a = await preparar();
    const fila = { id: 'mo', sabor: 'Gami', cantidad: 1 };
    assert.equal((await accion('stockBulk', { modo: 'salida', filas: [fila] }, 'principal', 'p', a.ctx)).status, 400);
    assert.equal((await accion('stockBulk', { modo: 'ajuste', filas: [] }, 'principal', 'p', a.ctx)).status, 400);
    const muchas = Array.from({ length: 501 }, () => fila);
    assert.equal((await accion('stockBulk', { modo: 'ajuste', filas: muchas }, 'principal', 'p', a.ctx)).status, 400);
  });

  test('conflictos agotados: 409', async () => {
    const a = await preparar();
    a.fallos.escrituras = 3;
    const r = await accion(
      'stockBulk',
      { modo: 'ajuste', filas: [{ id: 'mo', sabor: 'Gami', cantidad: 1 }] },
      'principal',
      'p',
      a.ctx,
    );
    assert.equal(r.status, 409);
  });
});

describe('ops action=price', () => {
  test('cambia solo ese producto de ese catálogo y audita antes → después', async () => {
    const a = await preparar();
    const r = await accion(
      'price',
      { catalogo: 'bulk', id: 'os5', precio: 26000, costo: 16000 },
      'principal',
      'principal',
      a.ctx,
    );
    assert.deepEqual(r, { producto: { id: 'os5', price: 26000, cost: 16000 } });
    const cs = a.leer(ALMACENES.siteConfig, 'site-v23');
    assert.equal(cs.cards[0].price, 26000);
    assert.deepEqual(cs.catalog, CATALOGO().catalog);
    const eventos = await listarAuditoria(new Date().toISOString().slice(0, 7), a.ctx);
    const ev = eventos.find((e) => e.tipo === 'precio');
    assert.equal(ev.detalle.startsWith('precio: bulk/os5 $25.000 → $26.000'), true);
    assert.equal(ev.detalle.includes('16000') || ev.detalle.includes('16.000'), false);
  });

  test('sin costo conserva el costo', async () => {
    const a = await preparar();
    const r = await accion('price', { catalogo: 'normal', id: 'mo', precio: 32000 }, 'principal', 'p', a.ctx);
    assert.deepEqual(r.producto, { id: 'mo', price: 32000, cost: 20000 });
  });

  test('id de otro catálogo: 404; catálogo o precio inválido: 400; no principal: 403', async () => {
    const a = await preparar();
    assert.equal(
      (await accion('price', { catalogo: 'normal', id: 'os5', precio: 1000 }, 'principal', 'p', a.ctx)).status,
      404,
    );
    assert.equal(
      (await accion('price', { catalogo: 'otro', id: 'mo', precio: 1000 }, 'principal', 'p', a.ctx)).status,
      400,
    );
    assert.equal(
      (await accion('price', { catalogo: 'normal', id: 'mo', precio: 0 }, 'principal', 'p', a.ctx)).status,
      400,
    );
    assert.equal(
      (await accion('price', { catalogo: 'normal', id: 'mo', precio: 1000, costo: -1 }, 'principal', 'p', a.ctx))
        .status,
      400,
    );
    assert.equal(
      (await accion('price', { catalogo: 'normal', id: 'mo', precio: 1000 }, 'respaldo', 'r', a.ctx)).status,
      403,
    );
  });
});

describe('ops action=catalogSave', () => {
  test('audita en v31 cambios de precio y productos agregados/quitados', async () => {
    const a = await preparar();
    const productos = [
      { ...CATALOGO().catalog[0], price: 33000 },
      { id: 'nuevo', brand: 'B', model: 'M', price: 9000, flavors: ['S'] },
    ];
    const r = await accion('catalogSave', { mode: 'catalog', products: productos }, 'principal', 'principal', a.ctx);
    assert.equal(r.saved, 2);
    const detalles = (await listarAuditoria(new Date().toISOString().slice(0, 7), a.ctx)).map((e) => e.detalle);
    assert.ok(detalles.includes('precio: normal/mo $31.000 → $33.000'));
    assert.ok(detalles.includes('producto agregado: normal/nuevo'));
    assert.ok(detalles.includes('producto quitado: normal/viejo'));
  });
});

// ---------- límite de pedidos por IP ----------
describe('limitePedidosPorHora', () => {
  test('defecto 8 y valores inválidos → 8', () => {
    for (const v of [undefined, '', 'abc', '0', '1001', '-3', '2.5', ' 9x'])
      assert.equal(limitePedidosPorHora({ NEBLUA_PEDIDOS_POR_HORA: v }), 8, String(v));
  });
  test('acepta enteros de 1 a 1000', () => {
    assert.equal(limitePedidosPorHora({ NEBLUA_PEDIDOS_POR_HORA: '1' }), 1);
    assert.equal(limitePedidosPorHora({ NEBLUA_PEDIDOS_POR_HORA: ' 50 ' }), 50);
    assert.equal(limitePedidosPorHora({ NEBLUA_PEDIDOS_POR_HORA: '1000' }), 1000);
  });
});
