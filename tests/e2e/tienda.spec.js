// Tienda: verificación de edad, carrito (normal y Compra 5+), pedido, mensaje de WhatsApp,
// stock reservado y expiración.
import { URL } from 'node:url';
import { test, expect } from '@playwright/test';
import { mensajePedido } from '../../js/tienda/whatsapp.js';
import { nombreProducto } from '../../js/comun/formato.js';
import {
  CLIENTE,
  accion,
  apiDe,
  apiPublica,
  cancelarSiPendiente,
  claveStock,
  clave,
  crearPedido,
  elegirProductos,
  entrarTienda,
  motivoSinClave,
  PAGINAS,
  prueba,
  REMOTO,
  sembrar,
  stockPublico,
  ver,
  agregarDesdeProducto,
} from './ayudantes.js';

let principal, productos, ajustes;
const creados = [];

test.beforeAll(async () => {
  test.skip(!clave('principal'), motivoSinClave('principal'));
  principal = await apiDe('principal');
  productos = await elegirProductos();
  ajustes = await sembrar(principal, productos);
});

// Cada test deja sus pedidos sin reservas colgadas.
test.afterEach(async () => {
  if (!principal) return;
  for (const numero of creados.splice(0)) await cancelarSiPendiente(principal, numero);
});

test.afterAll(async () => {
  await principal?.dispose();
});

async function expirarTodo() {
  const publica = await apiPublica();
  try {
    const r = await publica.get('/.netlify/functions/expirar-pedidos?ahora=2099-01-01T00:00:00.000Z');
    // netlify dev responde con un texto propio para funciones programadas (no el JSON de la función).
    expect(r.status()).toBe(200);
  } finally {
    await publica.dispose();
  }
}

/* global localStorage -- el evaluate corre en el navegador */
// Filas de Compra 5+ guardadas en el carrito: los sabores que la tienda asignó al surtido.
const surtidoEnCarrito = (page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('neblua-carrito-v1')).filter((c) => c.mode === 'bulk'));

// Agrega 1 unidad del producto normal (en su página) y 5 de la referencia Compra 5+ (en /mayoristas).
// Devuelve el surtido que quedó en el carrito.
async function llenarCarrito(page) {
  const { normal, bulk } = productos;
  await page.goto('/producto/' + normal.slug);
  await agregarDesdeProducto(page, normal.sabor);
  await expect(prueba(page, 'contador-carrito')).toHaveText('1');

  await page.goto('/mayoristas');
  const caja = page.locator('#compra5-' + bulk.id);
  await caja.getByRole('button', { name: 'Agregar 5 al carrito' }).click();
  await expect(prueba(page, 'contador-carrito')).toHaveText('6');
  return surtidoEnCarrito(page);
}

test('la verificación de edad bloquea la tienda hasta aceptar', async ({ page }) => {
  await page.goto('/');
  const puerta = page.getByRole('dialog', { name: 'SOLO PARA MAYORES DE 18 AÑOS' });
  await expect(puerta).toBeVisible();
  await page.getByRole('button', { name: 'Salir' }).click();
  await expect(puerta).toContainText('No puedes continuar sin ser mayor de edad.');
  await expect(page.getByRole('button', { name: 'Soy mayor de 18' })).toBeHidden();
  // En una pestaña nueva de la misma sesión vuelve a pedirse; al aceptar se cierra y no vuelve a salir.
  await page.reload();
  await page.getByRole('button', { name: 'Soy mayor de 18' }).click();
  await expect(puerta).toBeHidden();
  await page.reload();
  await expect(prueba(page, 'dialogo-edad')).toBeHidden();
  // Se recuerda al navegar entre páginas (Fase 2).
  for (const ruta of ['/catalogo', '/mayoristas', '/pedido']) {
    await page.goto(ruta);
    await expect(prueba(page, 'dialogo-edad')).toBeHidden();
  }
});

test('las rutas de la tienda: páginas, 404 propia y enlaces viejos con #', async ({ page, request }) => {
  const { normal } = productos;
  await entrarTienda(page);
  for (const ruta of PAGINAS.filter((r) => r !== '/no-existe')) {
    const r = await request.get(ruta);
    expect(r.status(), ruta).toBe(200);
  }
  const noExiste = await request.get('/no-existe');
  expect(noExiste.status()).toBe(404);
  expect(await noExiste.text()).toContain('Esta página se perdió en la niebla.');

  // Del catálogo a la página del producto por su slug.
  await page.goto('/catalogo');
  await page.locator(`[data-prueba="tarjeta-producto"][data-id="${normal.id}"] .tarjeta-producto-enlace`).click();
  await expect(page).toHaveURL(new RegExp('/producto/' + normal.slug + '$'));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(normal.modelo);

  // Enlaces viejos de la tienda de una página.
  await page.goto('/#producto-' + normal.id);
  await expect(page).toHaveURL(new RegExp('/producto/' + normal.slug + '$'));
  await page.goto('/#carrito');
  await expect(page).toHaveURL(/\/pedido$/);
  await page.goto('/#compra5-' + productos.bulk.id);
  await expect(page).toHaveURL(new RegExp('/mayoristas#compra5-' + productos.bulk.id + '$'));

  // Slug inexistente: aviso propio.
  await page.goto('/producto/no-existe-esta-referencia');
  await expect(page.getByRole('alert')).toContainText('No encontramos esa referencia');
});

test('agregar desde /catalogo y verlo en /pedido', async ({ page }) => {
  const { normal } = productos;
  await entrarTienda(page);
  await page.goto('/catalogo');
  // La tarjeta lleva a la página del producto, donde se elige sabor y se agrega (TASK-006/007).
  await page.locator(`[data-prueba="tarjeta-producto"][data-id="${normal.id}"] .tarjeta-producto-enlace`).click();
  await expect(page).toHaveURL(new RegExp('/producto/' + normal.slug + '$'));
  await agregarDesdeProducto(page, normal.sabor);
  await expect(prueba(page, 'contador-carrito')).toHaveText('1');
  await page.goto('/pedido');
  await expect(prueba(page, 'linea-carrito')).toHaveCount(1);
  await expect(prueba(page, 'linea-carrito')).toContainText(normal.sabor);
});

test('agregar al carrito un producto normal y 5 unidades de Compra 5+', async ({ page }) => {
  await entrarTienda(page);
  await llenarCarrito(page);
  // El carrito vive en el panel de la cabecera (TASK-004), en todas las páginas.
  await prueba(page, 'abrir-carrito').click();
  await expect(prueba(page, 'panel-carrito')).toBeVisible();
  const filas = prueba(page, 'linea-carrito');
  await expect(filas).toHaveCount(2);
  await expect(filas.nth(0)).toContainText('Catálogo');
  await expect(filas.nth(0)).toContainText(productos.normal.sabor);
  await expect(filas.nth(1)).toContainText('Compra 5+');
  await expect(filas.nth(1).locator('output')).toHaveText('5');
  await expect(prueba(page, 'unidades-carrito')).toHaveText('6');
  const total = productos.normal.precio + 5 * productos.bulk.precio;
  await expect(prueba(page, 'total-carrito')).toHaveText('$' + total.toLocaleString('es-CO'));
  await expect(prueba(page, 'hacer-pedido')).not.toHaveAttribute('aria-disabled', 'true');
});

test('Compra 5+ es surtida: solo unidades, mínimo 5 y una línea por referencia en el carrito', async ({ page }) => {
  const { bulk } = productos;
  await entrarTienda(page);
  await page.goto('/mayoristas');
  const caja = page.locator('#compra5-' + bulk.id);
  await expect(caja.getByRole('combobox')).toHaveCount(0);
  await expect(caja.getByRole('button', { name: /^Quitar una unidad/ })).toBeDisabled();
  await caja.getByRole('button', { name: /^Agregar una unidad/ }).click();
  await caja.getByRole('button', { name: 'Agregar 6 al carrito' }).click();
  await expect(prueba(page, 'contador-carrito')).toHaveText('6');

  const surtido = await surtidoEnCarrito(page);
  expect(surtido.reduce((n, c) => n + c.qty, 0)).toBe(6);
  expect(surtido.every((c) => c.qty <= 10)).toBe(true);

  await prueba(page, 'abrir-carrito').click();
  const filas = prueba(page, 'linea-carrito');
  await expect(filas).toHaveCount(1);
  await expect(filas).toContainText('Surtido · Compra 5+');
  await expect(filas.locator('output')).toHaveText('6');
  await expect(filas.getByRole('button', { name: /^(Sumar|Restar) una unidad/ })).toHaveCount(0);
});

test('/pedido: vacío sin carrito; con carrito, formulario directo, surtido agrupado y errores por campo', async ({
  page,
}) => {
  await entrarTienda(page);
  await page.goto('/pedido');
  await expect(page.getByRole('heading', { name: 'Tu carrito está vacío.' })).toBeVisible();
  await expect(prueba(page, 'form-pedido')).toBeHidden();

  await llenarCarrito(page);
  await page.goto('/pedido');
  await expect(prueba(page, 'form-pedido')).toBeVisible();
  await expect(page.locator('main').getByRole('button', { name: 'Hacer pedido' })).toHaveCount(0);
  await expect(page.locator('#checkoutOrderItems')).toContainText('Surtido · Compra 5+ · 5 unidades');

  await page.getByLabel('WhatsApp de contacto').fill('12345');
  await prueba(page, 'registrar-pedido').click();
  await expect(page.getByLabel('Nombre completo')).toBeFocused();
  await expect(page.getByLabel('Nombre completo')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#error-celular')).toHaveText('El celular debe tener 10 dígitos y empezar por 3.');
  await expect(page.locator('#error-adulto')).toBeVisible();
  await expect(prueba(page, 'pedido-creado')).toBeHidden();
});

test('registrar el pedido: código, texto exacto del wa.me sin datos personales y stock reservado', async ({ page }) => {
  const { normal, bulk } = productos;
  const antesNormal = await stockPublico(normal.id, normal.sabor);
  const reservadasAntes = (await ver(principal, 'inventory')).reservadas;

  await entrarTienda(page);
  const surtido = await llenarCarrito(page);
  const antesSurtido = await Promise.all(surtido.map((c) => stockPublico(bulk.id, c.flavor)));
  await prueba(page, 'abrir-carrito').click();
  await prueba(page, 'hacer-pedido').click();
  await expect(page).toHaveURL(/\/pedido$/);
  await expect(prueba(page, 'form-pedido')).toBeVisible();
  await page.getByLabel('Nombre completo').fill(CLIENTE.nombre);
  await page.getByLabel('WhatsApp de contacto').fill(CLIENTE.celularVisible);
  await page.getByLabel('Ciudad o municipio').fill(CLIENTE.ciudad);
  await page.getByLabel('Dirección completa').fill(CLIENTE.direccion);
  await page.getByLabel('Declaro ser mayor de 18 años').check();
  await page.getByLabel(/Autorizo el tratamiento de mis datos/).check();

  const respuesta = page.waitForResponse(
    (r) => r.url().includes('/.netlify/functions/orders') && r.request().method() === 'POST',
  );
  await prueba(page, 'registrar-pedido').click();
  const cuerpo = await (await respuesta).json();
  expect((await respuesta).status()).toBe(201);
  const order = cuerpo.order;
  creados.push(order.numero);

  expect(order.numero).toMatch(/^NV-\d{6}-[A-F0-9]{6}$/);
  await expect(prueba(page, 'pedido-creado')).toBeVisible();
  await expect(prueba(page, 'codigo-pedido')).toHaveText('Pedido ' + order.numero);

  // Texto exacto del enlace de WhatsApp.
  const enlace = prueba(page, 'enlace-whatsapp');
  await expect(enlace).toBeVisible();
  const href = await enlace.getAttribute('href');
  const url = new URL(href);
  expect(url.origin + url.pathname).toBe('https://wa.me/' + ajustes.whatsapp);
  const texto = url.searchParams.get('text');
  expect(texto).toBe(mensajePedido(order));

  const total = normal.precio + 5 * bulk.precio;
  expect(order.total).toBe(total);
  expect(texto.split('\n')).toEqual([
    'Pedido ' + order.numero,
    `• ${nombreProducto(normal.marca, normal.modelo).completo} · ${normal.sabor} × 1`,
    ...surtido.map((c) => `• ${nombreProducto(bulk.marca, bulk.modelo).completo} · ${c.flavor} × ${c.qty} (Compra 5+)`),
    'Total: $' + total.toLocaleString('es-CO'),
  ]);
  for (const dato of [CLIENTE.nombre, CLIENTE.celular, CLIENTE.celularVisible, CLIENTE.direccion, CLIENTE.ciudad])
    expect(texto).not.toContain(dato);

  // Stock reservado: baja exactamente lo pedido y sube `reservadas`.
  expect(await stockPublico(normal.id, normal.sabor)).toBe(antesNormal - 1);
  for (const [i, c] of surtido.entries()) expect(await stockPublico(bulk.id, c.flavor)).toBe(antesSurtido[i] - c.qty);
  expect((await ver(principal, 'inventory')).reservadas).toBe(reservadasAntes + 6);
  // El carrito queda vacío después de crear el pedido.
  await expect(prueba(page, 'contador-carrito')).toHaveText('0');
});

test('la expiración (?ahora=) pasa el pedido a expirado y devuelve el stock', async () => {
  test.skip(test.info().project.name !== 'escritorio', 'Prueba de servidor: basta con un proyecto.');
  test.skip(REMOTO, '?ahora= solo funciona en netlify dev (ADR-016); en staging se verifica el cron por logs.');
  const { normal, bulk } = productos;
  // Primero se vencen los pendientes que hubiera (de corridas anteriores) para medir solo este pedido.
  await expirarTodo();
  const antesNormal = await stockPublico(normal.id, normal.sabor);
  const antesBulk = await stockPublico(bulk.id, bulk.sabor);
  const order = await crearPedido([
    { ...normal, qty: 2 },
    { ...bulk, qty: 5, mode: 'bulk' },
  ]);
  creados.push(order.numero);
  expect(await stockPublico(normal.id, normal.sabor)).toBe(antesNormal - 2);
  expect(await stockPublico(bulk.id, bulk.sabor)).toBe(antesBulk - 5);
  const inv = await ver(principal, 'inventory');
  expect(inv.stock[claveStock(normal.id, normal.sabor)]).toBe(antesNormal - 2);

  await expirarTodo();
  const d = await ver(principal, 'order', { numero: order.numero });
  expect(d.order.estado).toBe('expirado');
  expect(await stockPublico(normal.id, normal.sabor)).toBe(antesNormal);
  expect(await stockPublico(bulk.id, bulk.sabor)).toBe(antesBulk);
  // Un pedido expirado ya no admite transiciones de pago.
  await accion(
    principal,
    'transition',
    { numero: order.numero, estado: 'pago_confirmado', datos: { metodo: 'nequi' } },
    409,
  );
});
