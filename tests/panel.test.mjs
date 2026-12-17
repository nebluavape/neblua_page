// Lógica pura del panel: indicador de configuración y nombres de producto.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estadoConfiguracion, nombreItem, tarjetasResumen } from '../js/admin/configuracion.js';
import {
  aCsv,
  ajustesDesdeFormulario,
  botonesPedido,
  bytesDataUrl,
  celdaCsv,
  dimensionesCompresion,
  filasCsvReporte,
  filasDesdeFormulario,
  filasStock,
  filtrarPedidos,
  mesColombia,
  moverProducto,
  parsearCsvStock,
  pestanasPorRol,
  productoDesdeFormulario,
  siguienteIntento,
  tarjetasReporte,
  valoresAjustes,
} from '../js/admin/logica.js';

const completo = {
  turnstile: { siteKey: true, secret: true },
  whatsapp: { configurado: true, origen: 'ajustes' },
  pagos: { nequi: true, breb: false },
  stock: { sabores: 57, conStock: 12, sinStock: 45 },
  criticos: [],
};

test('configuración completa: 4 filas configuradas y sin críticos', () => {
  const e = estadoConfiguracion(completo);
  assert.deepEqual(
    e.filas.map((f) => [f.nombre, f.ok]),
    [
      ['Turnstile', true],
      ['WhatsApp', true],
      ['Llaves de pago', true],
      ['Stock', true],
    ],
  );
  assert.equal(e.filas[3].detalle, '12 de 57 sabores con stock');
  assert.equal(e.filas[2].detalle, 'Solo Nequi');
  assert.equal(e.filas[1].detalle, 'Número tomado de Ajustes');
  assert.deepEqual(e.criticos, []);
});

test('faltantes: filas en "Falta" y críticos con nombres legibles', () => {
  const e = estadoConfiguracion({
    turnstile: { siteKey: true, secret: false },
    whatsapp: { configurado: false, origen: null },
    pagos: { nequi: false, breb: false },
    stock: { sabores: 57, conStock: 0, sinStock: 57 },
    criticos: ['turnstile', 'whatsapp', 'pagos', 'stock', 'otro'],
  });
  assert.ok(e.filas.every((f) => !f.ok));
  assert.equal(e.filas[0].detalle, 'Falta la llave secreta');
  assert.equal(e.filas[2].detalle, 'Ninguna llave configurada');
  assert.equal(e.filas[3].detalle, '0 de 57 sabores con stock');
  assert.deepEqual(e.criticos, ['Turnstile', 'WhatsApp', 'llaves de pago', 'stock', 'otro']);
});

test('sin lista de críticos: se deducen de las filas', () => {
  const { criticos, ...resto } = completo;
  assert.deepEqual(criticos, []);
  const e = estadoConfiguracion({ ...resto, whatsapp: { configurado: false } });
  assert.deepEqual(e.criticos, ['WhatsApp']);
});

test('respuesta inválida: devuelve null para mostrar "No se pudo comprobar"', () => {
  assert.equal(estadoConfiguracion(null), null);
  assert.equal(estadoConfiguracion({ error: 'Vista no válida' }), null);
  assert.equal(estadoConfiguracion('x'), null);
});

test('nunca expone valores: solo usa booleanos aunque llegue texto', () => {
  const e = estadoConfiguracion({ ...completo, turnstile: { siteKey: 'pk_SECRETO', secret: 'sk_SECRETO' } });
  assert.ok(!JSON.stringify(e).includes('SECRETO'));
});

test('nombreItem no repite la marca', () => {
  assert.equal(nombreItem('DEATH ROW', 'Death Row 5000'), 'DEATH ROW 5000');
  assert.equal(nombreItem('ELF BAR', 'BC5000'), 'ELF BAR BC5000');
  assert.equal(nombreItem(undefined, 'Solo modelo'), 'Solo modelo');
});

test('tarjetasResumen mapea la forma nueva del dashboard', () => {
  const summary = {
    porEstado: { pendiente_pago: 2, pago_confirmado: 3, enviado: 4, entregado: 5, cancelado: 1, expirado: 6 },
    sinGuia: 1,
    outOfStock: 52,
    lowStock: 0,
  };
  assert.deepEqual(
    tarjetasResumen(summary, 'principal').map((t) => [t.etiqueta, t.valor]),
    [
      ['Pendientes de pago', 2],
      ['Pago confirmado', 3],
      ['Enviados', 4],
      ['Entregados', 5],
      ['Expirados', 6],
      ['Enviados sin guía', 1],
      ['Sabores agotados', 52],
      ['Inventario bajo', 0],
    ],
  );
  assert.ok(!tarjetasResumen(summary, 'principal').some((t) => /gasto/i.test(t.etiqueta)));
});

test('tarjetasResumen: el encargado no ve pendientes de pago', () => {
  const t = tarjetasResumen({ porEstado: { pago_confirmado: 1 } }, 'encargado');
  assert.ok(!t.some((x) => x.etiqueta === 'Pendientes de pago'));
  assert.equal(t.length, 7);
});

test('tarjetasResumen tolera datos ausentes o con otra forma', () => {
  for (const s of [undefined, null, {}, { porEstado: 'x' }]) {
    const t = tarjetasResumen(s, 'respaldo');
    assert.equal(t.length, 8);
    assert.ok(t.every((x) => x.valor === '—'));
  }
});

// ---------- CSV seguro ----------

test('celdaCsv neutraliza fórmulas y escapa comillas', () => {
  assert.equal(celdaCsv('=SUMA(A1)'), `"'=SUMA(A1)"`);
  assert.equal(celdaCsv('+57 300'), `"'+57 300"`);
  assert.equal(celdaCsv('-1+1'), `"'-1+1"`);
  assert.equal(celdaCsv('@cmd'), `"'@cmd"`);
  assert.equal(celdaCsv('\tx'), `"'\tx"`);
  assert.equal(celdaCsv('\rx'), `"'\rx"`);
  assert.equal(celdaCsv('Uva "fría"'), '"Uva ""fría"""');
  assert.equal(celdaCsv('normal'), '"normal"');
  assert.equal(celdaCsv(null), '""');
});

test('celdaCsv deja los números finitos sin prefijo', () => {
  assert.equal(celdaCsv(44000), '44000');
  assert.equal(celdaCsv(-5), '-5');
  assert.equal(celdaCsv(NaN), '"NaN"');
});

test('aCsv une filas con coma y CRLF', () => {
  assert.equal(aCsv([['a', 1], ['=b']]), '"a",1\r\n"\'=b"');
});

// ---------- Pedidos ----------

const pedidos = [
  { numero: 'NV-261026-B85253', estado: 'pendiente_pago' },
  { numero: 'NV-261026-AAAAAA', estado: 'enviado' },
  { numero: 'NV-261025-CCCCCC', estado: 'pendiente_pago' },
];

test('filtrarPedidos por estado', () => {
  assert.deepEqual(
    filtrarPedidos(pedidos, { estado: 'pendiente_pago' }).map((p) => p.numero),
    ['NV-261026-B85253', 'NV-261025-CCCCCC'],
  );
  assert.equal(filtrarPedidos(pedidos, { estado: 'todos' }).length, 3);
  assert.equal(filtrarPedidos(pedidos, {}).length, 3);
});

test('filtrarPedidos por código, sin distinguir mayúsculas y combinable con estado', () => {
  assert.deepEqual(
    filtrarPedidos(pedidos, { q: ' nv-261026 ' }).map((p) => p.numero),
    ['NV-261026-B85253', 'NV-261026-AAAAAA'],
  );
  assert.deepEqual(
    filtrarPedidos(pedidos, { q: 'b85', estado: 'pendiente_pago' }).map((p) => p.numero),
    ['NV-261026-B85253'],
  );
  assert.deepEqual(filtrarPedidos(null, { q: 'x' }), []);
});

test('botonesPedido: sin acciones no hay botones de estado', () => {
  assert.deepEqual(botonesPedido({}), []);
  assert.deepEqual(botonesPedido({ acciones: 'x' }), []);
});

test('botonesPedido: pendiente con datos de pago para principal', () => {
  const b = botonesPedido({
    acciones: ['pago_confirmado', 'cancelado'],
    mensajes: { datosPago: { celular: '573000000000', texto: 'Hola' } },
  });
  assert.deepEqual(
    b.map((x) => x.id),
    ['datosPago', 'pago_confirmado', 'cancelado'],
  );
  assert.equal(b[0].etiqueta, 'Enviar datos de pago');
  assert.equal(b[2].etiqueta, 'Cancelar y liberar stock');
});

test('botonesPedido: enviado ofrece entregar y avisar despacho; ignora acciones desconocidas', () => {
  const b = botonesPedido({
    acciones: ['entregado', 'borrar'],
    mensajes: { despacho: { celular: '573000000000', texto: 'Guía 1' } },
  });
  assert.deepEqual(
    b.map((x) => x.id),
    ['despacho', 'entregado'],
  );
});

test('botonesPedido: mensaje sin celular válido no se muestra', () => {
  const b = botonesPedido({ acciones: [], mensajes: { datosPago: { celular: 'abc', texto: 'x' } } });
  assert.deepEqual(b, []);
});

// ---------- Stock ----------

test('parsearCsvStock con encabezado, coma y sabor entre comillas', () => {
  const r = parsearCsvStock('id,sabor,cantidad\nelf,"Uva, menta",5\n\nmo,Mango,0\n');
  assert.deepEqual(r.errores, []);
  assert.deepEqual(r.filas, [
    { fila: 2, id: 'elf', sabor: 'Uva, menta', cantidad: 5 },
    { fila: 4, id: 'mo', sabor: 'Mango', cantidad: 0 },
  ]);
});

test('parsearCsvStock con punto y coma y sin encabezado', () => {
  const r = parsearCsvStock('elf;Uva, menta;3\r\nmo;Mango;2');
  assert.deepEqual(
    r.filas.map((f) => [f.id, f.sabor, f.cantidad]),
    [
      ['elf', 'Uva, menta', 3],
      ['mo', 'Mango', 2],
    ],
  );
});

test('parsearCsvStock reporta errores por fila', () => {
  const r = parsearCsvStock('ELF,Uva,1\nmo,,1\nmo,Mango,-1\nmo,Mango,1.5\nmo,Mango,\nmo,Mango,1,extra');
  assert.deepEqual(
    r.errores.map((e) => e.fila),
    [1, 2, 3, 4, 5, 6],
  );
  assert.equal(r.filas.length, 0);
});

test('parsearCsvStock limita a 500 filas', () => {
  const texto = Array.from({ length: 501 }, (_, i) => `p${i},Uva,1`).join('\n');
  assert.match(parsearCsvStock(texto).errores[0].error, /500/);
});

test('filasDesdeFormulario omite vacíos y valida cantidades', () => {
  assert.deepEqual(filasDesdeFormulario('elf', { Uva: '4', Mango: '', Menta: ' 0 ' }), {
    filas: [
      { id: 'elf', sabor: 'Uva', cantidad: 4 },
      { id: 'elf', sabor: 'Menta', cantidad: 0 },
    ],
    errores: [],
  });
  assert.equal(filasDesdeFormulario('elf', { Uva: '-2' }).errores.length, 1);
});

test('filasStock une catálogos sin duplicar claves y usa nombreProducto', () => {
  const productos = [
    { id: 'death', brand: 'DEATH ROW', model: 'Death Row 5000', flavors: ['Mango', 'Uva'] },
    { id: 'death', brand: 'DEATH ROW', model: 'Death Row 5000', flavors: ['Mango'] },
  ];
  const f = filasStock(productos, { '["death","Mango"]': 4, '["oculto","Kiwi"]': 2 });
  assert.equal(f.length, 3);
  const mango = f.find((x) => x.sabor === 'Mango');
  assert.equal(mango.nombre, 'DEATH ROW 5000');
  assert.equal(mango.disponible, 4);
  assert.equal(f.find((x) => x.sabor === 'Uva').disponible, 0);
  assert.ok(f.some((x) => x.id === 'oculto' && x.disponible === 2));
});

// ---------- Fotos ----------

test('dimensionesCompresion conserva proporción y no agranda', () => {
  assert.deepEqual(dimensionesCompresion(4000, 3000, 1200), { ancho: 1200, alto: 900 });
  assert.deepEqual(dimensionesCompresion(600, 800, 1200), { ancho: 600, alto: 800 });
  assert.deepEqual(dimensionesCompresion(1000, 3000, 600), { ancho: 200, alto: 600 });
});

test('siguienteIntento baja calidad, luego reduce tamaño y termina', () => {
  let paso = siguienteIntento(null);
  assert.deepEqual(paso, { lado: 1200, calidad: 0.86 });
  const pasos = [];
  while (paso) {
    pasos.push(paso);
    paso = siguienteIntento(paso);
  }
  assert.ok(pasos.length > 6 && pasos.length < 60);
  assert.ok(pasos.every((p, i) => i === 0 || p.lado < pasos[i - 1].lado || p.calidad < pasos[i - 1].calidad));
  assert.ok(pasos.at(-1).lado >= 320);
});

test('bytesDataUrl calcula los bytes decodificados', () => {
  assert.equal(bytesDataUrl('data:image/webp;base64,QUJD'), 3);
  assert.equal(bytesDataUrl('data:image/webp;base64,QUI='), 2);
  assert.equal(bytesDataUrl('data:image/webp;base64,QQ=='), 1);
});

// ---------- Productos ----------

test('productoDesdeFormulario valida y conserva campos no editados', () => {
  const p = productoDesdeFormulario(
    {
      id: 'elf',
      brand: ' ELF BAR ',
      model: 'BC5000',
      price: '44000',
      cost: '',
      status: 'agotado',
      order: '3',
      flavors: 'Uva\n\nUva\nMango',
    },
    { accent: '#6ad5ff', photo: '/assets/catalogo/elf.webp' },
  );
  assert.equal(p.brand, 'ELF BAR');
  assert.equal(p.cost, 0);
  assert.equal(p.status, 'agotado');
  assert.deepEqual(p.flavors, ['Uva', 'Mango']);
  assert.equal(p.accent, '#6ad5ff');
  assert.equal(p.photo, '/assets/catalogo/elf.webp');
  assert.throws(() => productoDesdeFormulario({ id: 'Elf X', brand: 'a', model: 'b', price: 1, flavors: 'x' }), /ID/);
  assert.throws(() => productoDesdeFormulario({ id: 'e', brand: 'a', model: 'b', price: 0, flavors: 'x' }), /Precio/);
  assert.throws(() => productoDesdeFormulario({ id: 'e', brand: 'a', model: 'b', price: 1, flavors: ' ' }), /sabor/);
});

test('moverProducto intercambia posiciones y renumera', () => {
  const lista = [
    { id: 'a', order: 5 },
    { id: 'b', order: 1 },
    { id: 'c', order: 9 },
  ];
  assert.deepEqual(
    moverProducto(lista, 'a', -1).map((p) => [p.id, p.order]),
    [
      ['a', 1],
      ['b', 2],
      ['c', 3],
    ],
  );
  assert.deepEqual(
    moverProducto(lista, 'c', 1).map((p) => p.id),
    ['b', 'a', 'c'],
  );
});

// ---------- Ajustes ----------

test('valoresAjustes y ajustesDesdeFormulario van y vuelven', () => {
  const settings = {
    whatsapp: '573000000000',
    nequi: { llave: '3000000000', titular: 'Titular' },
    breb: { llave: '', titular: '' },
    horasExpiracion: 24,
    maxUnidadesPorPedido: 30,
    umbralReservas: 50,
    mensajeEnvio: 'El envío se paga al recibir.',
    plantillas: { datosPago: 'Pedido {numero}', despacho: 'Guía {guia}' },
    vendedor: {
      nombre: 'Tienda de Prueba',
      identificacion: '900000000-0',
      direccion: 'Calle 1 # 2-3',
      correo: 'pqr@example.com',
    },
  };
  assert.deepEqual(ajustesDesdeFormulario(valoresAjustes(settings)), settings);
});

test('ajustesDesdeFormulario rechaza números fuera de rango', () => {
  const base = valoresAjustes({});
  assert.throws(() => ajustesDesdeFormulario({ ...base, horasExpiracion: '0' }), /Horas/);
  assert.throws(() => ajustesDesdeFormulario({ ...base, maxUnidadesPorPedido: '4' }), /Máximo/);
  assert.throws(() => ajustesDesdeFormulario({ ...base, umbralReservas: '' }), /Umbral/);
  assert.throws(() => ajustesDesdeFormulario({ ...base, whatsapp: '30a' }), /WhatsApp/);
  assert.equal(ajustesDesdeFormulario({ ...base, whatsapp: '+57 300-000-0000' }).whatsapp, '573000000000');
});

// ---------- Roles, fechas y reportes ----------

test('pestanasPorRol: respaldo y encargado ven solo lo suyo', () => {
  const ids = (r) => pestanasPorRol(r).map((p) => p.id);
  assert.equal(ids('principal').length, 9);
  assert.deepEqual(ids('respaldo'), ['resumen', 'pedidos', 'stock', 'gastos']);
  assert.deepEqual(ids('encargado'), ['resumen', 'pedidos', 'stock']);
  assert.deepEqual(ids('otro'), []);
});

test('mesColombia usa UTC−5', () => {
  assert.equal(mesColombia(new Date('2026-11-01T03:00:00Z')), '2026-10');
  assert.equal(mesColombia(new Date('2026-11-01T06:00:00Z')), '2026-11');
});

const reporte = {
  month: '2026-10',
  ventas: { total: 100, nequi: 60, breb: 40, pedidosNequi: 2, pedidosBreb: 1 },
  pendientes: { pedidos: 1, total: 44 },
  gastos: 10,
  productos: [{ marca: 'DEATH ROW', modelo: 'Death Row 5000', sabor: '=Mango', modo: 'bulk', unidades: 5, total: 90 }],
};

test('tarjetasReporte separa Nequi y Bre-B y omite costos si no vienen', () => {
  const t = tarjetasReporte(reporte);
  assert.deepEqual(
    t.map((x) => x.etiqueta),
    ['Ventas Nequi', 'Ventas Bre-B', 'Ventas totales', 'Pendientes de pago', 'Gastos'],
  );
  const conCostos = tarjetasReporte({ ...reporte, costos: 30, utilidad: 60, margen: 60 });
  assert.ok(conCostos.some((x) => x.etiqueta === 'Margen' && x.valor === '60 %'));
  assert.equal(tarjetasReporte({ paymentsConfirmed: 1 }), null);
});

test('filasCsvReporte arma nombre con nombreProducto y el CSV queda protegido', () => {
  const filas = filasCsvReporte(reporte);
  assert.deepEqual(filas.at(-1), ['DEATH ROW 5000', '=Mango', 'Compra 5+', 5, 90]);
  assert.ok(aCsv(filas).includes(`"'=Mango"`));
});
