// /catalogo (TASK-006): filtros por marca y puffs con estado en la URL, búsqueda sin tildes, sin resultados,
// enlace de cada tarjeta a su página, error de carga con reintento y sin scroll horizontal.
/* global localStorage -- los addInitScript corren en el navegador */
import { test, expect } from '@playwright/test';
import { prueba, sinScrollHorizontal } from './ayudantes.js';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('neblua_edad_v1', JSON.stringify({ aceptada: true, fecha: new Date().toISOString() }));
  });
});

const visibles = (page) => page.locator('[data-prueba="tarjeta-producto"]:visible');

async function cargado(page, url = '/catalogo') {
  await page.goto(url);
  await expect(prueba(page, 'tarjeta-producto').first()).toBeAttached();
  await expect(page.locator('#catalogo-rejilla')).not.toHaveAttribute('aria-busy', 'true');
}

test('muestra todas las referencias con su contador', async ({ page }) => {
  await cargado(page);
  const total = await prueba(page, 'tarjeta-producto').count();
  expect(total).toBeGreaterThanOrEqual(6);
  await expect(page.locator('#catalogo-contador')).toHaveText(`${total} referencias`);
  await expect(visibles(page)).toHaveCount(total);
});

test('filtrar por marca actualiza la URL, el contador y las tarjetas sin recargar', async ({ page }) => {
  await cargado(page);
  const total = await visibles(page).count();
  await page.evaluate('window.__sinRecarga = true');
  await page.getByRole('button', { name: 'LOST MARY', exact: true }).click();
  await expect(page).toHaveURL(/[?&]marca=LOST%20MARY/);
  await expect(page.getByRole('button', { name: 'LOST MARY', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(visibles(page)).not.toHaveCount(total);
  const n = await visibles(page).count();
  await expect(page.locator('#catalogo-contador')).toHaveText(n === 1 ? '1 referencia' : `${n} referencias`);
  for (const tarjeta of await visibles(page).all()) await expect(tarjeta).toContainText('LOST MARY');
  expect(await page.evaluate('window.__sinRecarga')).toBe(true);
  // "Todas" restaura.
  await page.getByRole('button', { name: 'Todas' }).click();
  await expect(visibles(page)).toHaveCount(total);
  await expect(page).not.toHaveURL(/marca=/);
});

test('?marca= abre el catálogo ya filtrado y puffs filtra por rango', async ({ page }) => {
  await cargado(page, '/catalogo?marca=LOST%20MARY');
  await expect(page.getByRole('button', { name: 'LOST MARY', exact: true })).toHaveAttribute('aria-pressed', 'true');
  for (const tarjeta of await visibles(page).all()) await expect(tarjeta).toContainText('LOST MARY');
  await page.getByRole('button', { name: 'Más de 20.000' }).click();
  await expect(page).toHaveURL(/puffs=alto/);
  await expect(page.getByText('No hay referencias con ese filtro.')).toBeVisible();
  await page.getByRole('button', { name: 'Ver todo' }).click();
  await expect(page).not.toHaveURL(/marca=|puffs=/);
  await expect(page.getByText('No hay referencias con ese filtro.')).toBeHidden();
  await page.getByRole('button', { name: 'Más de 20.000' }).click();
  await expect(page).toHaveURL(/puffs=alto/);
  for (const tarjeta of await visibles(page).all()) await expect(tarjeta).toContainText(/(\d\d)K puffs/);
});

test('la búsqueda por sabor ignora tildes y mayúsculas', async ({ page }) => {
  await cargado(page);
  const total = await visibles(page).count();
  // "Strawberry Piñacolada" se encuentra escribiendo "pinacolada".
  await page.getByLabel('Busca marca, modelo o sabor').fill('PINACOLADA');
  await expect(visibles(page)).toHaveCount(1);
  await expect(page).toHaveURL(/q=PINACOLADA/);
  await expect(page.locator('#catalogo-contador')).toHaveText('1 referencia');
  await page.getByLabel('Busca marca, modelo o sabor').fill('');
  await expect(visibles(page)).toHaveCount(total);
});

test('sin resultados: aviso y "Ver todo" restaura el catálogo', async ({ page }) => {
  await cargado(page, '/catalogo?q=zzzz');
  await expect(visibles(page)).toHaveCount(0);
  await expect(page.getByText('No hay referencias con ese filtro.')).toBeVisible();
  await expect(page.locator('#catalogo-contador')).toHaveText('0 referencias');
  await page.getByRole('button', { name: 'Ver todo' }).click();
  await expect(visibles(page).first()).toBeVisible();
  await expect(page.getByLabel('Busca marca, modelo o sabor')).toHaveValue('');
  await expect(page).not.toHaveURL(/q=/);
});

test('cada tarjeta enlaza a /producto/<slug> y no tiene botones ni selectores', async ({ page }) => {
  await cargado(page);
  const primera = prueba(page, 'tarjeta-producto').first();
  await expect(primera.locator('button, select, input')).toHaveCount(0);
  const enlace = primera.getByRole('link');
  const href = await enlace.getAttribute('href');
  expect(href).toMatch(/^\/producto\/[a-z0-9-]+$/);
  await enlace.click();
  await expect(page).toHaveURL(new RegExp(href + '$'));
});

test('si el catálogo no carga: error con "Reintentar" que lo recupera', async ({ page }) => {
  await page.route('**/.netlify/functions/site-config*', (r) => r.abort());
  await page.goto('/catalogo');
  await expect(page.getByRole('alert')).toContainText('No pudimos cargar el catálogo');
  await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible();
  await page.unroute('**/.netlify/functions/site-config*');
  await page.getByRole('button', { name: 'Reintentar' }).click();
  await expect(prueba(page, 'tarjeta-producto').first()).toBeAttached();
});

test('sin scroll horizontal, con y sin filtros', async ({ page }) => {
  await cargado(page);
  expect(await sinScrollHorizontal(page)).toBe(true);
  await page.getByRole('button', { name: 'Más de 20.000' }).click();
  expect(await sinScrollHorizontal(page)).toBe(true);
});
