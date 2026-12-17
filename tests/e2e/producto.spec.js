// Página de producto /producto/<slug> (Fase 2, TASK-007): todas las referencias abren por slug, slug inválido, sabor
// preseleccionado con stock, agregar con modalidad "Catálogo", límite de 10 por sabor, todo agotado, interruptor
// dispositivo/caja, barra fija en móvil y <title>. Usa una referencia distinta de la que usan las demás suites y
// devuelve su stock al valor original al terminar.
/* global localStorage -- el addInitScript corre en el navegador */
import { test, expect } from '@playwright/test';
import { apiDe, apiPublica, accion, ver, clave, claveStock, elegirProductos, prueba } from './ayudantes.js';
import { slugProducto, nombreProducto } from '../../js/comun/formato.js';

const CLAVE_CARRITO = 'neblua-carrito-v1';
let catalogo = [];
let ref = null; // Referencia de prueba: { id, slug, flavors, photoBox, brand, model }
let original = []; // Stock real antes de las pruebas, para restaurarlo.

async function fijarStock(filas) {
  const principal = await apiDe('principal');
  try {
    const r = await accion(principal, 'stockBulk', { modo: 'ajuste', filas });
    expect(r.aplicadas).toBe(filas.length);
  } finally {
    await principal.dispose();
  }
}
// Primer sabor agotado, los demás con 20.
const sembrarParcial = () =>
  fijarStock(ref.flavors.map((sabor, i) => ({ id: ref.id, sabor, cantidad: i === 0 ? 0 : 20 })));

test.beforeAll(async () => {
  const api = await apiPublica();
  try {
    const r = await api.get('/.netlify/functions/site-config');
    catalogo = (await r.json()).catalog.filter(
      (p) => p.visible !== false && ['publicado', 'agotado'].includes(p.status),
    );
  } finally {
    await api.dispose();
  }
  if (!clave('principal')) return;
  const usados = await elegirProductos();
  const libres = catalogo.filter(
    (p) => p.status === 'publicado' && p.flavors.length >= 2 && ![usados.normal.id, usados.bulk.id].includes(p.id),
  );
  ref = libres.find((p) => p.photoBox) || libres[0];
  expect(ref, 'referencia de prueba').toBeTruthy();
  const principal = await apiDe('principal');
  try {
    const { stock } = await ver(principal, 'inventory');
    original = ref.flavors.map((sabor) => ({
      id: ref.id,
      sabor,
      cantidad: Number(stock?.[claveStock(ref.id, sabor)]) || 0,
    }));
  } finally {
    await principal.dispose();
  }
  await sembrarParcial();
});

test.afterAll(async () => {
  if (original.length) await fijarStock(original);
});

// Edad aceptada (y carrito opcional) antes de cargar la página.
async function preparar(page, carrito = []) {
  await page.addInitScript(
    ([claveCarrito, items]) => {
      localStorage.setItem('neblua_edad_v1', JSON.stringify({ aceptada: true, fecha: new Date().toISOString() }));
      localStorage.setItem(claveCarrito, JSON.stringify(items));
    },
    [CLAVE_CARRITO, carrito],
  );
}
const ruta = (p) => '/producto/' + slugProducto(p.brand, p.model);
const chip = (page, sabor) => prueba(page, 'selector-sabor').locator('.chip', { hasText: sabor });
const conClave = () => test.skip(!clave('principal'), 'Necesita la clave del rol principal para sembrar stock.');

test('todas las referencias del catálogo abren por su slug', async ({ page }) => {
  await preparar(page);
  expect(catalogo.length).toBeGreaterThan(0);
  for (const p of catalogo) {
    await page.goto(ruta(p));
    await expect(page.getByRole('heading', { level: 1 }), p.id).toHaveText(nombreProducto(p.brand, p.model).modelo);
    await expect(page.locator('#productoNoEncontrado')).toBeHidden();
  }
});

test('un slug inválido muestra "No encontramos esa referencia" con noindex', async ({ page }) => {
  await preparar(page);
  await page.goto('/producto/no-existe-esta-referencia');
  await expect(page.getByRole('alert')).toContainText('No encontramos esa referencia');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
  await expect(page).toHaveTitle('Referencia no encontrada | NEBLUA VAPE');
});

test('el <title> es "modelo · marca | NEBLUA VAPE" y la descripción trae el precio', async ({ page }) => {
  await preparar(page);
  const p = catalogo[0];
  const n = nombreProducto(p.brand, p.model);
  await page.goto(ruta(p));
  await expect(page).toHaveTitle([n.modelo, n.marca].filter(Boolean).join(' · ') + ' | NEBLUA VAPE');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    'content',
    new RegExp('\\$' + p.price.toLocaleString('es-CO').replace('.', '\\.')),
  );
});

test('preselecciona el primer sabor con stock y el agotado no se puede elegir', async ({ page }) => {
  conClave();
  await preparar(page);
  await page.goto(ruta(ref));
  const agotado = chip(page, ref.flavors[0]);
  await expect(agotado).toHaveAttribute('aria-disabled', 'true');
  await expect(agotado).toContainText('Agotado');
  await expect(chip(page, ref.flavors[1])).toHaveAttribute('aria-pressed', 'true');
  // aria-disabled: Playwright no hace clic en un control deshabilitado; se despacha el clic a mano.
  await agotado.dispatchEvent('click');
  await expect(agotado).toHaveAttribute('aria-pressed', 'false');
  await expect(prueba(page, 'agregar')).toBeEnabled();
});

test('agregar suma al contador y el carrito muestra la modalidad Catálogo', async ({ page }) => {
  conClave();
  await preparar(page);
  await page.goto(ruta(ref));
  await expect(chip(page, ref.flavors[1])).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Agregar al carrito' }).click();
  await expect(prueba(page, 'contador-carrito')).toHaveText('1');
  await prueba(page, 'abrir-carrito').click();
  const linea = prueba(page, 'linea-carrito');
  await expect(linea).toHaveCount(1);
  await expect(linea).toContainText(ref.flavors[1] + ' · Catálogo');
});

test('no se pasa de 10 por sabor sumando el carrito', async ({ page }) => {
  conClave();
  await preparar(page, [{ id: ref.id, flavor: ref.flavors[1], qty: 9, mode: 'normal' }]);
  await page.goto(ruta(ref));
  await expect(prueba(page, 'limite-sabor')).toContainText('Máximo 10 por sabor, sumando Compra 5+.');
  await expect(prueba(page, 'limite-sabor')).toContainText('Ya tienes 9');
  await expect(page.getByRole('button', { name: 'Agregar uno' })).toBeDisabled();
  await prueba(page, 'agregar').click();
  await expect(prueba(page, 'contador-carrito')).toHaveText('10');
  await expect(prueba(page, 'agregar')).toBeDisabled();
  await expect(prueba(page, 'limite-sabor')).toContainText('Ya tienes 10');
});

test('todo agotado: botón deshabilitado y "Sin stock por ahora"', async ({ page }) => {
  conClave();
  await fijarStock(ref.flavors.map((sabor) => ({ id: ref.id, sabor, cantidad: 0 })));
  try {
    await preparar(page);
    await page.goto(ruta(ref));
    await expect(page.getByText('Sin stock por ahora')).toBeVisible();
    await expect(prueba(page, 'agregar')).toBeDisabled();
    await expect(prueba(page, 'selector-sabor').locator('.chip[aria-pressed="true"]')).toHaveCount(0);
  } finally {
    await sembrarParcial();
  }
});

test('el interruptor dispositivo/caja cambia aria-pressed', async ({ page }) => {
  const p = catalogo.find((x) => x.photoBox || x.photo);
  test.skip(!p, 'Ninguna referencia tiene foto de caja.');
  await preparar(page);
  await page.goto(ruta(p));
  const caja = page.getByRole('button', { name: 'Caja' });
  const dispositivo = page.getByRole('button', { name: 'Dispositivo' });
  await expect(dispositivo).toHaveAttribute('aria-pressed', 'true');
  await caja.click();
  await expect(caja).toHaveAttribute('aria-pressed', 'true');
  await expect(dispositivo).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#productoFotoCaja')).toHaveCSS('opacity', '1');
});

test('móvil: la barra fija se ve mientras el botón principal está fuera de pantalla', async ({ page }) => {
  test.skip(test.info().project.name !== 'movil-375', 'Solo en móvil.');
  await preparar(page);
  const p = catalogo.find((x) => x.status === 'publicado') || catalogo[0];
  await page.goto(ruta(p));
  const barra = page.locator('#barraAgregar');
  // Arriba, con la escena en pantalla, el botón queda debajo del pliegue: la barra está visible y dentro del viewport.
  await expect(barra).toHaveClass(/barra-agregar-visible/);
  await expect(barra.getByRole('button', { name: /^Agregar · \$/ })).toBeVisible();
  const caja = await barra.boundingBox();
  expect(caja.y + caja.height).toBeLessThanOrEqual(812 + 1);
  expect(caja.height).toBeGreaterThanOrEqual(48);
  // Al bajar hasta el botón principal, la barra se va.
  await prueba(page, 'agregar').scrollIntoViewIfNeeded();
  await expect(barra).not.toHaveClass(/barra-agregar-visible/);
  await expect(barra).toHaveCSS('opacity', '0');
});
