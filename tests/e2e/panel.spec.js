// Panel (principal): login por la interfaz, ciclo completo de un pedido, cancelación con devolución
// de stock y edición de stock desde la pestaña Stock.
import { URL } from 'node:url';
import { test, expect } from '@playwright/test';
import { nombreProducto, puffsTexto } from '../../js/comun/formato.js';
import {
  CLIENTE,
  apiDe,
  cancelarSiPendiente,
  clave,
  claveStock,
  crearPedido,
  elegirProductos,
  loginPanel,
  motivoSinClave,
  sembrar,
  stockPublico,
  ver,
} from './ayudantes.js';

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

const COP = (n) => '$' + n.toLocaleString('es-CO');

// Pedidos → buscar por código → Ver detalle.
async function abrirPedido(page, numero) {
  await page.locator('#nav').getByRole('button', { name: 'Pedidos', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Pedidos', exact: true })).toBeVisible();
  await page.getByLabel('Buscar por código').fill(numero);
  const tarjetas = page.locator('article.order');
  await expect(tarjetas).toHaveCount(1);
  await expect(tarjetas.first()).toContainText(numero);
  await tarjetas.first().getByRole('button', { name: 'Ver detalle' }).click();
  await expect(page.getByRole('heading', { name: numero })).toBeVisible();
}

const estadoDetalle = (page) => page.locator('.detalle-cabeza .pill');

test('ciclo del pedido en el panel: datos de pago, pago confirmado, enviado y entregado', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  const { normal } = productos;
  const order = await crearPedido([{ ...normal, qty: 2 }]);
  creados.push(order.numero);
  expect(order.total).toBe(normal.precio * 2);

  await loginPanel(page, 'principal');
  await abrirPedido(page, order.numero);
  await expect(estadoDetalle(page)).toHaveText('Pendiente de pago');

  // "Enviar datos de pago": wa.me al celular del cliente con el número del pedido y el total.
  const enlace = page.getByRole('link', { name: 'Enviar datos de pago' });
  const href = await enlace.getAttribute('href');
  expect(href.startsWith('https://wa.me/57' + CLIENTE.celular + '?text=')).toBe(true);
  const texto = new URL(href).searchParams.get('text');
  expect(texto).toContain(order.numero);
  expect(texto).toContain(COP(order.total));

  // Confirmar pago con Nequi.
  await page.getByRole('button', { name: 'Confirmar pago', exact: true }).click();
  await page.getByLabel('Nequi', { exact: true }).check();
  await page.getByRole('button', { name: 'Confirmar pago recibido' }).click();
  await expect(estadoDetalle(page)).toHaveText('Pago confirmado');
  let d = await ver(principal, 'order', { numero: order.numero });
  expect(d.order.estado).toBe('pago_confirmado');
  expect(d.order.pago.metodo).toBe('nequi');
  await expect(page.getByRole('link', { name: 'Enviar datos de pago' })).toHaveCount(0);

  // Marcar enviado con transportadora y guía.
  await page.getByRole('button', { name: 'Marcar enviado' }).click();
  await page.getByLabel('Transportadora').fill('Transportadora de prueba');
  await page.getByLabel('Número de guía').fill('GUIA-E2E-0001');
  await page.getByRole('button', { name: 'Guardar envío' }).click();
  await expect(estadoDetalle(page)).toHaveText('Enviado');
  const despacho = page.getByRole('link', { name: 'Avisar despacho por WhatsApp' });
  const textoDespacho = new URL(await despacho.getAttribute('href')).searchParams.get('text');
  expect(textoDespacho).toContain('GUIA-E2E-0001');
  d = await ver(principal, 'order', { numero: order.numero });
  expect(d.order.estado).toBe('enviado');
  expect(d.order.envio).toMatchObject({ transportadora: 'Transportadora de prueba', guia: 'GUIA-E2E-0001' });

  // Marcar entregado.
  await page.getByRole('button', { name: 'Marcar entregado' }).click();
  await expect(estadoDetalle(page)).toHaveText('Entregado');
  d = await ver(principal, 'order', { numero: order.numero });
  expect(d.order.estado).toBe('entregado');
  expect(d.acciones).toEqual([]);
});

test('cancelar y liberar stock desde el panel', async ({ page, context }) => {
  page.on('dialog', (d) => d.accept());
  const { normal, bulk } = productos;
  const antesNormal = await stockPublico(normal.id, normal.sabor);
  const antesBulk = await stockPublico(bulk.id, bulk.sabor);
  const order = await crearPedido([
    { ...normal, qty: 1 },
    { ...bulk, qty: 5, mode: 'bulk' },
  ]);
  creados.push(order.numero);
  expect(await stockPublico(normal.id, normal.sabor)).toBe(antesNormal - 1);

  await context.clearCookies();
  await loginPanel(page, 'principal');
  await abrirPedido(page, order.numero);
  await page.getByRole('button', { name: 'Cancelar y liberar stock' }).click();
  await page.getByRole('button', { name: 'Sí, cancelar el pedido' }).click();
  await expect(estadoDetalle(page)).toHaveText('Cancelado');

  const d = await ver(principal, 'order', { numero: order.numero });
  expect(d.order.estado).toBe('cancelado');
  expect(await stockPublico(normal.id, normal.sabor)).toBe(antesNormal);
  expect(await stockPublico(bulk.id, bulk.sabor)).toBe(antesBulk);
});

test('editar stock desde la pestaña Stock: +1, Fijar y carga masiva CSV', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  const { normal } = productos;
  const nombre =
    nombreProducto(normal.marca, normal.modelo).completo + (normal.puffs ? ' · ' + puffsTexto(normal.puffs) : '');
  const stockApi = async () => (await ver(principal, 'inventory')).stock[claveStock(normal.id, normal.sabor)];
  const antes = await stockApi();

  await loginPanel(page, 'principal');
  await page.locator('#nav').getByRole('button', { name: 'Stock', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Stock', exact: true })).toBeVisible();

  const sumar = page.getByRole('button', { name: `Sumar 1 a ${nombre} ${normal.sabor}`, exact: true });
  const fila = page.locator('.stockrow').filter({ has: sumar });
  await sumar.click();
  await expect(fila.locator('.cantidad')).toHaveText(String(antes + 1));
  expect(await stockApi()).toBe(antes + 1);

  await fila.getByLabel(`Fijar stock de ${nombre} ${normal.sabor}`, { exact: true }).fill('17');
  await fila.getByRole('button', { name: 'Fijar', exact: true }).click();
  await expect(fila.locator('.cantidad')).toHaveText('17');
  expect(await stockApi()).toBe(17);

  // Carga masiva por CSV (modo ajuste por defecto).
  await page.getByText('Pegar CSV (id,sabor,cantidad)').click();
  const sabor = /[",;]/.test(normal.sabor) ? '"' + normal.sabor.replace(/"/g, '""') + '"' : normal.sabor;
  await page.getByLabel(/Filas CSV/).fill(`id,sabor,cantidad\n${normal.id},${sabor},20`);
  await page.getByRole('button', { name: 'Vista previa' }).click();
  await expect(page.getByText('1 filas listas para fijar.')).toBeVisible();
  await page.getByRole('button', { name: 'Aplicar CSV' }).click();
  await expect(page.locator('#toast')).toContainText('Stock actualizado: 1 filas.');
  await expect.poll(stockApi).toBe(20);
});
