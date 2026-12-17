// Roles: lo que cada rol recibe del servidor y las pestañas que ve en el panel.
import { test, expect } from '@playwright/test';
import {
  accion,
  apiDe,
  cancelarSiPendiente,
  clave,
  crearPedido,
  elegirProductos,
  motivoSinClave,
  sembrar,
  sesionEnNavegador,
  ver,
} from './ayudantes.js';

const SOLO_ESCRITORIO = 'Prueba de servidor: basta con un proyecto.';
const PROHIBIDAS_ENCARGADO = ['total', 'pago', 'precio', 'subtotal', 'costo'];

// Claves presentes en cualquier nivel de un objeto JSON.
function claves(valor, acc = new Set()) {
  if (Array.isArray(valor)) for (const v of valor) claves(v, acc);
  else if (valor && typeof valor === 'object')
    for (const [k, v] of Object.entries(valor)) {
      acc.add(k);
      claves(v, acc);
    }
  return acc;
}

let principal, productos;
const creados = [];

test.beforeAll(async () => {
  test.skip(!clave('principal'), motivoSinClave('principal'));
  principal = await apiDe('principal');
  productos = await elegirProductos();
  await sembrar(principal, productos);
});

test.afterEach(async () => {
  if (!principal) return;
  for (const numero of creados.splice(0)) await cancelarSiPendiente(principal, numero);
});

test.afterAll(async () => {
  await principal?.dispose();
});

test('encargado: sin totales, pagos, precios ni costos; sin reportes, ajustes ni precios', async () => {
  test.skip(test.info().project.name !== 'escritorio', SOLO_ESCRITORIO);
  test.skip(!clave('encargado'), motivoSinClave('encargado'));
  // Un pedido con pago confirmado (el encargado solo ve pago_confirmado, enviado y entregado).
  const order = await crearPedido([
    { ...productos.normal, qty: 1 },
    { ...productos.bulk, qty: 5, mode: 'bulk' },
  ]);
  creados.push(order.numero);
  await accion(principal, 'transition', {
    numero: order.numero,
    estado: 'pago_confirmado',
    datos: { metodo: 'nequi' },
  });

  const encargado = await apiDe('encargado');
  try {
    const lista = await ver(encargado, 'orders', { q: order.numero });
    expect(lista.orders.map((p) => p.numero)).toContain(order.numero);
    expect(lista).not.toHaveProperty('reservadas');
    const detalle = await ver(encargado, 'order', { numero: order.numero });
    expect(detalle.order.numero).toBe(order.numero);
    expect(detalle.order.items.length).toBe(2);
    for (const cuerpo of [lista, detalle]) {
      const presentes = claves(cuerpo);
      for (const k of PROHIBIDAS_ENCARGADO) expect(presentes.has(k), `clave "${k}" para el encargado`).toBe(false);
    }
    expect(detalle.mensajes?.datosPago).toBeUndefined();
    // Un pedido pendiente no existe para el encargado.
    const pendiente = await crearPedido([{ ...productos.normal, qty: 1 }]);
    creados.push(pendiente.numero);
    await ver(encargado, 'order', { numero: pendiente.numero }, 404);

    await ver(encargado, 'reports', {}, 403);
    await ver(encargado, 'settings', {}, 403);
    await ver(encargado, 'catalog', {}, 403);
    await accion(encargado, 'price', { catalogo: 'normal', id: productos.normal.id, precio: 1000 }, 403);
    await accion(
      encargado,
      'stock',
      { id: productos.normal.id, flavor: productos.normal.sabor, kind: 'entrada', qty: 1 },
      403,
    );
  } finally {
    await encargado.dispose();
  }
});

test('respaldo: sin reportes, catálogo privado ni ajustes (ADR-027)', async () => {
  test.skip(test.info().project.name !== 'escritorio', SOLO_ESCRITORIO);
  test.skip(!clave('respaldo'), motivoSinClave('respaldo'));
  const respaldo = await apiDe('respaldo');
  try {
    await ver(respaldo, 'reports', {}, 403);
    await ver(respaldo, 'catalog', {}, 403);
    await ver(respaldo, 'settings', {}, 403);
    // El principal sí recibe costos y utilidad.
    const completo = await ver(principal, 'reports');
    expect(completo.report).toHaveProperty('costos');
    expect(completo.report).toHaveProperty('utilidad');
  } finally {
    await respaldo.dispose();
  }
});

test('encargado en la interfaz: no ve Productos, Precios, Reportes ni Ajustes', async ({ page, context }) => {
  test.skip(!clave('encargado'), motivoSinClave('encargado'));
  await sesionEnNavegador(context, 'encargado');
  await page.goto('/admin.html');
  await expect(page.locator('#who')).toContainText('Encargado');
  const nav = page.locator('#nav');
  for (const visible of ['Resumen', 'Pedidos', 'Stock'])
    await expect(nav.getByRole('button', { name: visible, exact: true })).toBeVisible();
  for (const oculta of ['Productos', 'Precios', 'Reportes', 'Ajustes', 'Gastos', 'Historial'])
    await expect(nav.getByRole('button', { name: oculta, exact: true })).toHaveCount(0);
  // En Stock solo ve cantidades: sin botones para editar.
  await nav.getByRole('button', { name: 'Stock', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Stock', exact: true })).toBeVisible();
  await expect(page.locator('.stockrow').first()).toBeVisible();
  await expect(page.getByRole('button', { name: /^Sumar 1 a / })).toHaveCount(0);
  await expect(page.getByText('Carga masiva')).toHaveCount(0);
});

test('respaldo en la interfaz: ve Gastos pero no Reportes, Productos, Precios ni Ajustes', async ({
  page,
  context,
}) => {
  test.skip(!clave('respaldo'), motivoSinClave('respaldo'));
  await sesionEnNavegador(context, 'respaldo');
  await page.goto('/admin.html');
  await expect(page.locator('#who')).toContainText('Respaldo');
  const nav = page.locator('#nav');
  for (const visible of ['Pedidos', 'Stock', 'Gastos'])
    await expect(nav.getByRole('button', { name: visible, exact: true })).toBeVisible();
  for (const oculta of ['Reportes', 'Productos', 'Precios', 'Ajustes', 'Historial'])
    await expect(nav.getByRole('button', { name: oculta, exact: true })).toHaveCount(0);
});

// Resumen (S12/S13): la respuesta HTTP real de view=dashboard según el rol, y lo que pinta el panel.
const DINERO = ['total', 'ventas', 'metodos', 'nequi', 'breb', 'costos', 'gastos', 'utilidad', 'margen', 'ticket'];

test('dashboard por rol: encargado sin dinero ni pendientes; respaldo solo métodos y por vencer', async () => {
  test.skip(test.info().project.name !== 'escritorio', SOLO_ESCRITORIO);
  test.skip(!clave('encargado') || !clave('respaldo'), motivoSinClave('encargado'));
  // Un pedido pagado y uno pendiente, para que haya datos de dinero que filtrar.
  const pagado = await crearPedido([{ ...productos.normal, qty: 1 }]);
  creados.push(pagado.numero);
  await accion(principal, 'transition', {
    numero: pagado.numero,
    estado: 'pago_confirmado',
    datos: { metodo: 'breb' },
  });
  // Pendiente con expiración de 1 h para que venza hoy (se restaura la expiración de Ajustes).
  const { settings } = await ver(principal, 'settings');
  await accion(principal, 'settings', { settings: { horasExpiracion: 1 } });
  let pendiente;
  try {
    pendiente = await crearPedido([{ ...productos.normal, qty: 1 }]);
  } finally {
    await accion(principal, 'settings', { settings: { horasExpiracion: settings.horasExpiracion } });
  }
  creados.push(pendiente.numero);
  // Pasadas las 23:00 de Colombia vence mañana y no debe aparecer.
  const finDeHoy = Date.parse(
    new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 10) + 'T23:59:59.999-05:00',
  );
  const venceHoy = Date.parse(pendiente.expiraEn) <= finDeHoy;

  const completo = await ver(principal, 'dashboard');
  expect(completo.metricas.ventas.total).toBeGreaterThan(0);
  expect(completo.metricas.rentabilidad).toHaveProperty('utilidad');
  expect(completo.metricas.porVencer.map((p) => p.numero).includes(pendiente.numero)).toBe(venceHoy);

  const encargado = await apiDe('encargado');
  const respaldo = await apiDe('respaldo');
  try {
    const e = await ver(encargado, 'dashboard');
    expect(e.metricas).toEqual({});
    const presentes = claves(e);
    for (const k of [...DINERO, 'porVencer', 'pendiente_pago'])
      expect(presentes.has(k), `clave "${k}" para el encargado`).toBe(false);

    const r = await ver(respaldo, 'dashboard');
    expect(Object.keys(r.metricas).sort()).toEqual(['metodos', 'porVencer']);
    expect(r.metricas.metodos.pedidosBreb).toBeGreaterThan(0);
    expect(r.metricas.porVencer.map((p) => p.numero).includes(pendiente.numero)).toBe(venceHoy);
    const delRespaldo = claves(r);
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
      expect(delRespaldo.has(k), `clave "${k}" para el respaldo`).toBe(false);
  } finally {
    await encargado.dispose();
    await respaldo.dispose();
  }
});

for (const [rol, visibles, ocultos] of [
  [
    'principal',
    ['Ventas del mes', 'Tendencia del mes', 'Nequi y Bre-B', 'Pendientes que vencen hoy', 'Rentabilidad', 'Operación'],
    [],
  ],
  [
    'respaldo',
    ['Nequi y Bre-B', 'Pendientes que vencen hoy', 'Operación'],
    ['Ventas del mes', 'Tendencia del mes', 'Productos más vendidos', 'Rentabilidad'],
  ],
  [
    'encargado',
    ['Operación'],
    ['Ventas del mes', 'Tendencia del mes', 'Nequi y Bre-B', 'Pendientes que vencen hoy', 'Rentabilidad'],
  ],
]) {
  test(`Resumen del panel para ${rol}: solo los tableros de su rol`, async ({ page, context }) => {
    test.skip(!clave(rol), motivoSinClave(rol));
    await sesionEnNavegador(context, rol);
    await page.goto('/admin.html');
    await expect(page.getByRole('heading', { name: 'Resumen de operación' })).toBeVisible();
    for (const t of visibles) await expect(page.getByRole('heading', { name: t, exact: true })).toBeVisible();
    for (const t of ocultos) await expect(page.getByRole('heading', { name: t, exact: true })).toHaveCount(0);
  });
}
