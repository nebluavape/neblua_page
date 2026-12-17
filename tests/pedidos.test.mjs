// Tests de la lógica de pedidos, inventario, expiración y migración con un almacén falso en memoria.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { leerConEtag, actualizar } from '../netlify/functions/lib/blobs.mjs';
import { normalizarCelular } from '../netlify/functions/lib/celular.mjs';
import { ALMACENES } from '../netlify/functions/lib/contexto.mjs';
import { ajustar, leerInventario, reservar, liberar } from '../netlify/functions/lib/inventario.mjs';
import { crearPedido, obtenerPedido, transicionar, vistaPedido } from '../netlify/functions/lib/pedidos.mjs';
import { expirarVencidos, resolverAhora } from '../netlify/functions/lib/expiracion.mjs';
import { migrarV25 } from '../netlify/functions/lib/migracion.mjs';
import { estadoConfiguracion } from '../netlify/functions/lib/estado-config.mjs';
import { resumenStock } from '../netlify/functions/lib/catalogo.mjs';
import { guardarAjustes, leerAjustes } from '../netlify/functions/lib/ajustes.mjs';
import { listarAuditoria } from '../netlify/functions/lib/auditoria.mjs';

// ---------- Almacén falso con semántica real de onlyIfMatch / onlyIfNew ----------
function crearAlmacenes({ conEtag = true } = {}) {
  const datos = new Map(); // nombre → Map(key → { texto, etag })
  const llamadas = [];
  let version = 0;
  const fallos = { escrituras: 0 }; // fuerza conflictos en las próximas N escrituras condicionales
  const store = (nombre) => {
    if (!datos.has(nombre)) datos.set(nombre, new Map());
    const m = datos.get(nombre);
    const parse = (e, type) => (type === 'json' ? JSON.parse(e.texto) : e.texto);
    return {
      async getWithMetadata(key, { type } = {}) {
        llamadas.push(`${nombre}:getWithMetadata:${key}`);
        const e = m.get(key);
        if (!e) return null;
        return { data: parse(e, type), etag: conEtag ? e.etag : undefined, metadata: {} };
      },
      async get(key, { type } = {}) {
        llamadas.push(`${nombre}:get:${key}`);
        const e = m.get(key);
        return e ? parse(e, type) : null;
      },
      async setJSON(key, valor, opts = {}) {
        llamadas.push(`${nombre}:set:${key}`);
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
        llamadas.push(`${nombre}:list:${prefix}`);
        return {
          blobs: [...m].filter(([k]) => k.startsWith(prefix)).map(([key, e]) => ({ key, etag: e.etag })),
        };
      },
      async delete(key) {
        m.delete(key);
      },
    };
  };
  const leer = (nombre, key) => {
    const e = datos.get(nombre)?.get(key);
    return e ? JSON.parse(e.texto) : null;
  };
  const escrituras = () => llamadas.filter((l) => l.includes(':set:')).length;
  const ctx = { store, esperar: async () => {}, env: { NETLIFY_DEV: 'true' } };
  return { ctx, store, leer, llamadas, escrituras, fallos, datos };
}

const k = (id, sabor) => JSON.stringify([id, sabor]);
const CATALOGO = {
  catalog: [
    {
      id: 'mo',
      brand: 'LOST MARY',
      model: 'MO5000',
      price: 31000,
      cost: 20000,
      flavors: ['Gami', 'Pure'],
      status: 'publicado',
    },
    { id: 'viejo', brand: 'X', model: 'Agotado', price: 10000, flavors: ['A'], status: 'agotado' },
  ],
  cards: [
    { id: 'os5', brand: 'LOST MARY', model: 'OS5000', price: 25000, flavors: ['Mango', 'Lima'], status: 'publicado' },
  ],
};
const CLIENTE = { nombre: 'Cliente Prueba', celular: '300 000 0000', ciudad: 'Guacarí', direccion: 'Calle 1 # 2-3' };

async function preparar(
  opciones = {},
  stock = { [k('mo', 'Gami')]: 10, [k('mo', 'Pure')]: 10, [k('os5', 'Mango')]: 10, [k('os5', 'Lima')]: 10 },
) {
  const a = crearAlmacenes(opciones);
  await a.store(ALMACENES.siteConfig).setJSON('site-v23', CATALOGO);
  await a.store(ALMACENES.inventario).setJSON('inventario', { stock, reservas: {}, movimientos: [] });
  return a;
}
const pedidoBase = (items) => ({ customer: CLIENTE, items, adult: true, privacyConsent: true });

// ---------- blobs ----------
describe('leerConEtag y actualizar', () => {
  test('con ETag en la lectura no llama a list', async () => {
    const a = crearAlmacenes({ conEtag: true });
    await a.store('s').setJSON('clave', { n: 1 });
    a.llamadas.length = 0;
    const r = await leerConEtag(a.store('s'), 'clave');
    assert.deepEqual(r.data, { n: 1 });
    assert.ok(r.etag);
    assert.equal(a.llamadas.filter((l) => l.includes(':list:')).length, 0);
  });

  test('sin ETag usa list ANTES de leer los datos y toma el etag de la clave exacta', async () => {
    const a = crearAlmacenes({ conEtag: false });
    await a.store('s').setJSON('clave', { n: 1 });
    await a.store('s').setJSON('clave-otra', { n: 2 });
    a.llamadas.length = 0;
    const r = await leerConEtag(a.store('s'), 'clave');
    assert.deepEqual(r.data, { n: 1 });
    assert.equal(r.etag, '"v1"');
    assert.deepEqual(a.llamadas, ['s:getWithMetadata:clave', 's:list:clave', 's:getWithMetadata:clave']);
  });

  test('sin ETag la actualización funciona (ya no da 409 local)', async () => {
    const a = crearAlmacenes({ conEtag: false });
    await a.store('s').setJSON('clave', { n: 1 });
    const r = await actualizar(a.store('s'), 'clave', (v) => ((v.n += 1), {}), { esperar: async () => {} });
    assert.equal(r.ok, true);
    assert.deepEqual(a.leer('s', 'clave'), { n: 2 });
  });

  test('si fn devuelve error no escribe', async () => {
    const a = crearAlmacenes();
    const r = await actualizar(a.store('s'), 'clave', () => ({ error: 'no' }));
    assert.equal(r.error, 'no');
    assert.equal(a.escrituras(), 0);
  });

  test('tras 3 conflictos devuelve { conflicto: true } y espera con backoff', async () => {
    const a = crearAlmacenes();
    await a.store('s').setJSON('clave', { n: 1 });
    a.fallos.escrituras = 3;
    const esperas = [];
    const r = await actualizar(a.store('s'), 'clave', (v) => ((v.n += 1), {}), {
      esperar: async (ms) => esperas.push(ms),
    });
    assert.deepEqual(r, { conflicto: true });
    assert.equal(esperas.length, 2);
    assert.ok(esperas[0] >= 50 && esperas[0] < 100);
    assert.ok(esperas[1] >= 150 && esperas[1] < 200);
    assert.deepEqual(a.leer('s', 'clave'), { n: 1 });
  });
});

// ---------- celular ----------
describe('normalizarCelular', () => {
  const validos = [
    ['3001234567', '3001234567'],
    ['300 123 4567', '3001234567'],
    ['300-123-4567', '3001234567'],
    ['(300) 123 4567', '3001234567'],
    ['+57 300 123 4567', '3001234567'],
    ['573001234567', '3001234567'],
    ['+573001234567', '3001234567'],
  ];
  for (const [entrada, salida] of validos)
    test(`acepta ${entrada}`, () => assert.equal(normalizarCelular(entrada), salida));
  const invalidos = [
    '',
    null,
    '2001234567',
    '300123456',
    '30012345678',
    '+1 300 123 4567',
    '300.123.4567',
    'abc3001234567',
    '6012345678',
  ];
  for (const v of invalidos) test(`rechaza ${JSON.stringify(v)}`, () => assert.equal(normalizarCelular(v), null));
});

// ---------- inventario ----------
describe('inventario', () => {
  test('reserva atómica de varios sabores', async () => {
    const a = await preparar();
    const r = await reservar(
      'NV-261026-AAAAAA',
      [
        { key: k('mo', 'Gami'), cantidad: 3 },
        { key: k('os5', 'Mango'), cantidad: 5 },
      ],
      '2026-10-27T00:00:00.000Z',
      a.ctx,
    );
    assert.equal(r.ok, true);
    const inv = await leerInventario(a.ctx);
    assert.equal(inv.stock[k('mo', 'Gami')], 7);
    assert.equal(inv.stock[k('os5', 'Mango')], 5);
    assert.equal(inv.reservas['NV-261026-AAAAAA'].items.length, 2);
  });

  test('sin stock de un sabor no escribe nada', async () => {
    const a = await preparar({}, { [k('mo', 'Gami')]: 10, [k('mo', 'Pure')]: 1 });
    const antes = a.escrituras();
    const r = await reservar(
      'NV-261026-AAAAAA',
      [
        { key: k('mo', 'Gami'), cantidad: 3 },
        { key: k('mo', 'Pure'), cantidad: 2 },
      ],
      'x',
      a.ctx,
    );
    assert.equal(r.error, 'sin_stock');
    assert.deepEqual(r.faltantes, [k('mo', 'Pure')]);
    assert.equal(a.escrituras(), antes);
    assert.equal((await leerInventario(a.ctx)).stock[k('mo', 'Gami')], 10);
  });

  test('un sabor sin clave equivale a 0', async () => {
    const a = await preparar({}, {});
    const r = await reservar('NV-261026-AAAAAA', [{ key: k('mo', 'Gami'), cantidad: 1 }], 'x', a.ctx);
    assert.equal(r.error, 'sin_stock');
  });

  test('ajustar nunca deja stock negativo', async () => {
    const a = await preparar({}, { [k('mo', 'Gami')]: 2 });
    const r = await ajustar(k('mo', 'Gami'), 'salida', 3, 'principal', '', a.ctx);
    assert.equal(r.status, 409);
    assert.equal((await ajustar(k('mo', 'Gami'), 'entrada', 3, 'principal', '', a.ctx)).despues, 5);
    assert.equal((await ajustar(k('mo', 'Gami'), 'ajuste', 0, 'principal', '', a.ctx)).despues, 0);
  });

  test('liberar es idempotente', async () => {
    const a = await preparar();
    await reservar('NV-261026-AAAAAA', [{ key: k('mo', 'Gami'), cantidad: 4 }], 'x', a.ctx);
    assert.equal((await liberar('NV-261026-AAAAAA', '', a.ctx)).liberado, true);
    assert.equal((await liberar('NV-261026-AAAAAA', '', a.ctx)).liberado, false);
    assert.equal((await leerInventario(a.ctx)).stock[k('mo', 'Gami')], 10);
  });
});

// ---------- creación de pedidos ----------
describe('crearPedido', () => {
  test('crea el pedido, reserva stock y recalcula precios', async () => {
    const a = await preparar();
    const r = await crearPedido(
      pedidoBase([
        { id: 'mo', flavor: 'Gami', qty: 2, mode: 'normal', price: 1 },
        { id: 'os5', flavor: 'Mango', qty: 5, mode: 'bulk' },
      ]),
      a.ctx,
    );
    assert.match(r.pedido.numero, /^NV-\d{6}-[A-F0-9]{6}$/);
    assert.equal(r.pedido.total, 2 * 31000 + 5 * 25000);
    assert.equal(r.pedido.stock, 'reservado');
    assert.equal(r.pedido.cliente.celular, '3000000000');
    const inv = await leerInventario(a.ctx);
    assert.equal(inv.stock[k('mo', 'Gami')], 8);
    assert.ok(inv.reservas[r.pedido.numero]);
    assert.ok(await obtenerPedido(r.pedido.numero, a.ctx));
  });

  test('respeta el tope de unidades por pedido de Ajustes', async () => {
    const a = await preparar();
    await guardarAjustes({ maxUnidadesPorPedido: 5 }, 'principal', a.ctx);
    await assert.rejects(
      crearPedido(
        pedidoBase([
          { id: 'mo', flavor: 'Gami', qty: 3 },
          { id: 'mo', flavor: 'Pure', qty: 3 },
        ]),
        a.ctx,
      ),
      /máximo de 5 unidades/,
    );
  });

  test('máximo 10 por sabor sumando ambas modalidades', async () => {
    const a = await preparar();
    await a.store(ALMACENES.siteConfig).setJSON('site-v23', {
      ...CATALOGO,
      cards: [{ ...CATALOGO.catalog[0], price: 25000 }],
    });
    await assert.rejects(
      crearPedido(
        pedidoBase([
          { id: 'mo', flavor: 'Gami', qty: 5 },
          { id: 'mo', flavor: 'Gami', qty: 6, mode: 'bulk' },
        ]),
        a.ctx,
      ),
      /Máximo 10 unidades por sabor/,
    );
  });

  test('Compra 5+ exige mínimo 5 por referencia (sabores surtidos permitidos)', async () => {
    const a = await preparar();
    await assert.rejects(
      crearPedido(pedidoBase([{ id: 'os5', flavor: 'Mango', qty: 4, mode: 'bulk' }]), a.ctx),
      /mínimo 5/,
    );
    const ok = await crearPedido(
      pedidoBase([
        { id: 'os5', flavor: 'Mango', qty: 3, mode: 'bulk' },
        { id: 'os5', flavor: 'Lima', qty: 2, mode: 'bulk' },
      ]),
      a.ctx,
    );
    assert.ok(ok.pedido);
  });

  test('un producto agotado no se puede pedir', async () => {
    const a = await preparar();
    await assert.rejects(crearPedido(pedidoBase([{ id: 'viejo', flavor: 'A', qty: 1 }]), a.ctx), /agotado/);
  });

  test('sin stock devuelve 409 con los sabores', async () => {
    const a = await preparar({}, { [k('mo', 'Gami')]: 1 });
    const r = await crearPedido(pedidoBase([{ id: 'mo', flavor: 'Gami', qty: 2 }]), a.ctx);
    assert.equal(r.status, 409);
    assert.deepEqual(r.sinStock, [{ id: 'mo', sabor: 'Gami' }]);
  });

  test('exige mayoría de edad y consentimiento', async () => {
    const a = await preparar();
    await assert.rejects(
      crearPedido({ ...pedidoBase([{ id: 'mo', flavor: 'Gami', qty: 1 }]), adult: false }, a.ctx),
      /mayor de edad/,
    );
  });

  test('conflicto tras 3 intentos: 409 "Hubo mucha demanda" y evento en auditoría', async () => {
    const a = await preparar();
    a.fallos.escrituras = 3;
    const r = await crearPedido(pedidoBase([{ id: 'mo', flavor: 'Gami', qty: 1 }]), a.ctx);
    assert.deepEqual(r, { error: 'Hubo mucha demanda, intenta de nuevo.', status: 409 });
    const mes = new Date().toISOString().slice(0, 7);
    const eventos = await listarAuditoria(mes, a.ctx);
    assert.ok(eventos.some((e) => e.tipo === 'conflicto'));
    assert.equal((await leerInventario(a.ctx)).stock[k('mo', 'Gami')], 10);
  });
});

// ---------- transiciones ----------
describe('transicionar', () => {
  const crear = async (a) =>
    (await crearPedido(pedidoBase([{ id: 'mo', flavor: 'Gami', qty: 4 }]), a.ctx)).pedido.numero;

  test('rechaza transiciones no permitidas', async () => {
    const a = await preparar();
    const n = await crear(a);
    const r = await transicionar(n, 'enviado', 'principal', 'principal', { transportadora: 'X', guia: '1' }, a.ctx);
    assert.equal(r.status, 409);
    const r2 = await transicionar(n, 'pago_confirmado', 'enc', 'encargado', { metodo: 'nequi' }, a.ctx);
    assert.equal(r2.status, 403);
  });

  test('pago confirmado exige método y consume la reserva sin devolver stock', async () => {
    const a = await preparar();
    const n = await crear(a);
    await assert.rejects(transicionar(n, 'pago_confirmado', 'principal', 'principal', {}, a.ctx), /Nequi o Bre-B/);
    const r = await transicionar(n, 'pago_confirmado', 'principal', 'principal', { metodo: 'breb' }, a.ctx);
    assert.equal(r.pedido.estado, 'pago_confirmado');
    assert.equal(r.pedido.pago.metodo, 'breb');
    assert.equal(r.pedido.stock, 'consumido');
    const inv = await leerInventario(a.ctx);
    assert.equal(inv.reservas[n], undefined);
    assert.equal(inv.stock[k('mo', 'Gami')], 6);
  });

  test('cancelar desde pendiente libera una sola vez', async () => {
    const a = await preparar();
    const n = await crear(a);
    assert.equal((await transicionar(n, 'cancelado', 'r', 'respaldo', {}, a.ctx)).pedido.stock, 'liberado');
    assert.equal((await leerInventario(a.ctx)).stock[k('mo', 'Gami')], 10);
    assert.equal((await transicionar(n, 'cancelado', 'r', 'respaldo', {}, a.ctx)).status, 409);
    assert.equal((await leerInventario(a.ctx)).stock[k('mo', 'Gami')], 10);
  });

  test('cancelar un pedido pagado devuelve el stock una sola vez y solo para principal', async () => {
    const a = await preparar();
    const n = await crear(a);
    await transicionar(n, 'pago_confirmado', 'principal', 'principal', { metodo: 'nequi' }, a.ctx);
    assert.equal((await transicionar(n, 'cancelado', 'r', 'respaldo', {}, a.ctx)).status, 403);
    const r = await transicionar(n, 'cancelado', 'principal', 'principal', {}, a.ctx);
    assert.equal(r.pedido.stock, 'devuelto');
    assert.equal((await leerInventario(a.ctx)).stock[k('mo', 'Gami')], 10);
    assert.equal((await transicionar(n, 'cancelado', 'principal', 'principal', {}, a.ctx)).status, 409);
    assert.equal((await leerInventario(a.ctx)).stock[k('mo', 'Gami')], 10);
  });

  test('enviado exige transportadora y guía; entregado registra la fecha', async () => {
    const a = await preparar();
    const n = await crear(a);
    await transicionar(n, 'pago_confirmado', 'principal', 'principal', { metodo: 'nequi' }, a.ctx);
    await assert.rejects(transicionar(n, 'enviado', 'enc', 'encargado', { transportadora: 'X' }, a.ctx), /guía/);
    await transicionar(n, 'enviado', 'enc', 'encargado', { transportadora: 'Servientrega', guia: '123' }, a.ctx);
    const r = await transicionar(n, 'entregado', 'enc', 'encargado', {}, a.ctx);
    assert.ok(r.pedido.envio.entregadoEn);
    assert.equal(r.pedido.historial.length, 4);
  });

  test('el encargado no ve precios, totales, costos ni pago', async () => {
    const a = await preparar();
    const n = await crear(a);
    const v = vistaPedido(await obtenerPedido(n, a.ctx), 'encargado');
    const json = JSON.stringify(v);
    assert.equal('total' in v, false);
    assert.equal('pago' in v, false);
    for (const campo of ['"precio"', '"subtotal"', '"costo"']) assert.equal(json.includes(campo), false);
    assert.equal('costo' in vistaPedido(await obtenerPedido(n, a.ctx), 'respaldo').items[0], false);
  });
});

// ---------- expiración ----------
describe('expiración', () => {
  test('expira un pedido pendiente vencido y libera el stock', async () => {
    const a = await preparar();
    const { pedido } = await crearPedido(pedidoBase([{ id: 'mo', flavor: 'Gami', qty: 3 }]), a.ctx);
    const antes = await expirarVencidos(new Date(Date.parse(pedido.expiraEn) - 1000), a.ctx);
    assert.deepEqual(antes.expirados, []);
    const r = await expirarVencidos(new Date(Date.parse(pedido.expiraEn) + 1000), a.ctx);
    assert.deepEqual(r.expirados, [pedido.numero]);
    assert.equal((await obtenerPedido(pedido.numero, a.ctx)).estado, 'expirado');
    assert.equal((await leerInventario(a.ctx)).stock[k('mo', 'Gami')], 10);
  });

  test('libera una reserva huérfana (sin pedido)', async () => {
    const a = await preparar();
    await reservar('NV-261026-ABCDEF', [{ key: k('mo', 'Pure'), cantidad: 2 }], '2026-01-01T00:00:00.000Z', a.ctx);
    const r = await expirarVencidos(new Date('2026-01-02T00:00:00.000Z'), a.ctx);
    assert.deepEqual(r.huerfanas, ['NV-261026-ABCDEF']);
    const inv = await leerInventario(a.ctx);
    assert.equal(inv.stock[k('mo', 'Pure')], 10);
    assert.equal(inv.reservas['NV-261026-ABCDEF'], undefined);
  });

  test('con el pedido en otro estado sin marca que lo explique no toca el stock y alerta', async () => {
    const a = await preparar();
    const { pedido } = await crearPedido(pedidoBase([{ id: 'mo', flavor: 'Gami', qty: 3 }]), a.ctx);
    const key = `pedidos/20${pedido.numero.slice(3, 5)}-${pedido.numero.slice(5, 7)}/${pedido.numero}`;
    await a.store(ALMACENES.pedidos).setJSON(key, { ...pedido, estado: 'enviado', stock: 'reservado' });
    const r = await expirarVencidos(new Date(Date.parse(pedido.expiraEn) + 1000), a.ctx);
    assert.deepEqual(r.alertas, [pedido.numero]);
    assert.equal((await leerInventario(a.ctx)).stock[k('mo', 'Gami')], 7);
  });

  test('?ahora= solo se acepta con NETLIFY_DEV exactamente "true"', () => {
    const real = new Date('2026-01-01T00:00:00.000Z');
    const url = 'http://localhost:8888/.netlify/functions/expirar-pedidos?ahora=2030-01-01T00:00:00.000Z';
    assert.equal(resolverAhora(url, { NETLIFY_DEV: 'true' }, real).toISOString(), '2030-01-01T00:00:00.000Z');
    assert.equal(resolverAhora(url, {}, real), real);
    assert.equal(resolverAhora(url, { NETLIFY_DEV: '1' }, real), real);
    assert.equal(resolverAhora(url, { NETLIFY_DEV: 'TRUE' }, real), real);
    assert.equal(resolverAhora(url.replace(/ahora=.*/, 'ahora=basura'), { NETLIFY_DEV: 'true' }, real), real);
  });
});

// ---------- migración ----------
describe('migración V25', () => {
  const V25 = {
    orders: [
      {
        id: '0f8fad5b-d9cb-469f-a165-70867728950e',
        number: 'NV-260901-AAAAAA',
        status: 'pago_en_revision',
        customer: {
          nombre: 'Ana',
          telefono: '+57 300 000 0000',
          ciudad: 'Buga',
          direccion: 'Calle 9',
          barrio: 'Centro',
        },
        items: [
          {
            id: 'mo',
            brand: 'LOST MARY',
            model: 'MO5000',
            flavor: 'Gami',
            mode: 'normal',
            qty: 1,
            price: 31000,
            subtotal: 31000,
            costAtSale: 20000,
          },
        ],
        amount: 31000,
        createdAt: '2026-09-01T10:00:00.000Z',
        proofSubmittedAt: '2026-09-01T11:00:00.000Z',
      },
      { id: 'x', number: 'NV-260902-BBBBBB', status: 'preparando', customer: {}, items: [], amount: 0 },
      { id: 'y', number: 'NV-260903-CCCCCC', status: 'entregado', customer: {}, items: [], amount: 0 },
      { id: 'z', number: 'NV-260904-DDDDDD', status: 'cancelado', customer: {}, items: [], amount: 0 },
    ],
    inventory: { [k('mo', 'Gami')]: 7 },
    settings: { paymentMode: 'nequi', nequiKey: 'LLAVE-DE-PRUEBA', shippingMessage: 'Mensaje de prueba' },
  };
  const conV25 = async () => {
    const a = crearAlmacenes();
    await a.store(ALMACENES.ordersV25).setJSON('state', V25);
    await a.store(ALMACENES.siteConfig).setJSON('site-v23', {
      catalog: [{ ...CATALOGO.catalog[0], photo: 'data:image/png;base64,AAAA' }],
      cards: [{ ...CATALOGO.cards[0], photoBox: 'data:image/webp;base64,BBBB' }],
    });
    return a;
  };

  test('dryRun no escribe nada y lista números y fotos base64', async () => {
    const a = await conV25();
    const antes = a.escrituras();
    const r = await migrarV25({ dryRun: true }, a.ctx);
    assert.equal(a.escrituras(), antes);
    assert.equal(r.pedidos, 4);
    assert.deepEqual(r.numeros, ['NV-260901-AAAAAA', 'NV-260902-BBBBBB', 'NV-260903-CCCCCC', 'NV-260904-DDDDDD']);
    assert.deepEqual(
      r.fotosBase64.map((f) => [f.catalogo, f.id, f.campos]),
      [
        ['catalog', 'mo', ['photo']],
        ['cards', 'os5', ['photoBox']],
      ],
    );
  });

  test('aplica el mapeo de estados, no toca V25 y es idempotente', async () => {
    const a = await conV25();
    const v25Antes = JSON.stringify(a.leer(ALMACENES.ordersV25, 'state'));
    const r = await migrarV25({ dryRun: false }, a.ctx);
    assert.equal(r.creados, 4);
    const p1 = await obtenerPedido('NV-260901-AAAAAA', a.ctx);
    assert.equal(p1.estado, 'pendiente_pago');
    assert.equal(p1.stock, 'liberado');
    assert.equal(p1.expiraEn, null);
    assert.equal(p1.cliente.celular, '3000000000');
    assert.equal(p1.comprobanteV25, '0f8fad5b-d9cb-469f-a165-70867728950e');
    assert.equal((await obtenerPedido('NV-260902-BBBBBB', a.ctx)).estado, 'pago_confirmado');
    assert.equal((await obtenerPedido('NV-260903-CCCCCC', a.ctx)).estado, 'entregado');
    assert.equal((await obtenerPedido('NV-260904-DDDDDD', a.ctx)).estado, 'cancelado');
    assert.equal((await leerInventario(a.ctx)).stock[k('mo', 'Gami')], 7);
    assert.equal((await leerAjustes(a.ctx)).nequi.llave, 'LLAVE-DE-PRUEBA');
    assert.equal(JSON.stringify(a.leer(ALMACENES.ordersV25, 'state')), v25Antes);
    // Un pedido migrado pendiente no expira solo.
    assert.deepEqual((await expirarVencidos(new Date('2099-01-01'), a.ctx)).expirados, []);
    const escrituras = a.escrituras();
    const r2 = await migrarV25({ dryRun: false }, a.ctx);
    assert.equal(r2.yaMigrado, true);
    assert.equal(a.escrituras(), escrituras);
  });
});

// ---------- configStatus ----------
describe('estadoConfiguracion', () => {
  test('solo devuelve booleanos y conteos, nunca valores', async () => {
    const a = await preparar({}, { [k('mo', 'Gami')]: 3 });
    a.ctx.env = {
      NEBLUA_TURNSTILE_SITE_KEY: 'SITEKEY-SECRETO-1',
      NEBLUA_TURNSTILE_SECRET: 'SECRET-SECRETO-2',
      NEBLUA_WHATSAPP_DEFAULT: '3001112233',
    };
    await guardarAjustes(
      {
        nequi: { llave: 'LLAVE-SECRETA-3', titular: 'TITULAR-4' },
        vendedor: { nombre: 'VENDEDOR-5', identificacion: 'NIT-6', correo: 'pqr@example.com' },
      },
      'principal',
      a.ctx,
    );
    const e = await estadoConfiguracion(a.ctx);
    assert.deepEqual(e, {
      turnstile: { siteKey: true, secret: true },
      whatsapp: { configurado: true, origen: 'variable' },
      pagos: { nequi: true, breb: false },
      stock: { sabores: 4, conStock: 1, sinStock: 3 },
      vendedor: { completo: true },
      blobs: { etagNativo: true },
      criticos: [],
    });
    const json = JSON.stringify(e);
    for (const secreto of ['SECRETO', 'LLAVE', 'TITULAR', '3001112233', 'VENDEDOR', 'NIT-6', 'pqr@'])
      assert.equal(json.includes(secreto), false);
  });

  test('blobs.etagNativo: true si la lectura trae ETag (producción), false si no (netlify dev)', async () => {
    assert.equal((await estadoConfiguracion((await preparar()).ctx)).blobs.etagNativo, true);
    const local = await preparar({ conEtag: false });
    assert.equal((await estadoConfiguracion(local.ctx)).blobs.etagNativo, false);
    const vacio = crearAlmacenes();
    assert.equal((await estadoConfiguracion(vacio.ctx)).blobs.etagNativo, null);
  });

  test('marca los faltantes críticos', async () => {
    const a = await preparar({}, {});
    a.ctx.env = {};
    const e = await estadoConfiguracion(a.ctx);
    assert.deepEqual(e.criticos, ['turnstile', 'whatsapp', 'pagos', 'stock', 'vendedor']);
    assert.equal(e.whatsapp.origen, null);
  });
});

// ---------- resumen de stock (dashboard y configStatus comparten la misma función) ----------
describe('resumenStock', () => {
  const catalogos = {
    normal: [{ id: 'a', status: 'publicado', flavors: ['Uno', 'Dos'] }],
    bulk: [
      { id: 'b', status: 'publicado', flavors: ['Tres'] },
      { id: 'c', status: 'agotado', flavors: ['Cuatro'] },
    ],
  };

  test('un sabor sin registro cuenta como agotado', () => {
    const r = resumenStock(catalogos, { [k('a', 'Uno')]: 12 });
    assert.deepEqual(r, { sabores: 3, conStock: 1, sinStock: 2, bajo: 0 });
  });

  test('stock bajo es entre 1 y 3 unidades; 0 y negativos son agotados', () => {
    const r = resumenStock(catalogos, { [k('a', 'Uno')]: 3, [k('a', 'Dos')]: 0, [k('b', 'Tres')]: 4 });
    assert.equal(r.bajo, 1);
    assert.equal(r.sinStock, 1);
  });

  test('configStatus usa los mismos conteos', async () => {
    const a = await preparar({}, { [k('mo', 'Gami')]: 2 });
    const e = await estadoConfiguracion(a.ctx);
    const r = resumenStock({ normal: CATALOGO.catalog, bulk: CATALOGO.cards }, { [k('mo', 'Gami')]: 2 });
    assert.deepEqual(e.stock, { sabores: r.sabores, conStock: r.conStock, sinStock: r.sinStock });
    assert.equal(r.bajo, 1);
  });
});
