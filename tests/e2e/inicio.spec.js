// Inicio / (Fase 2, TASK-005): hero con titular, foto (LCP) y CTAs; visible sin JS y sin GSAP; "Agregar" del hero
// (con selector de sabor si hay varios con stock); exactamente 2 ScrollTriggers con movimiento y ninguno en reducido;
// marcas a /catalogo?marca=; #como-comprar; sin scroll horizontal a 320 y 375 px.
// Siembra stock en la primera referencia del catálogo y lo devuelve a su valor original al terminar.
/* global window, document, localStorage, getComputedStyle, requestIdleCallback -- los evaluate corren en el navegador */
import { test, expect } from '@playwright/test';
import { apiDe, apiPublica, accion, ver, clave, claveStock, prueba, sinScrollHorizontal } from './ayudantes.js';
import { VISUALES } from '../../js/tienda/productos-visual.js';

let ref = null; // Primera referencia publicada del catálogo normal (será la del hero si tiene stock y foto recortada)
let original = [];

async function fijarStock(filas) {
  const principal = await apiDe('principal');
  try {
    const r = await accion(principal, 'stockBulk', { modo: 'ajuste', filas });
    expect(r.aplicadas).toBe(filas.length);
  } finally {
    await principal.dispose();
  }
}

test.beforeAll(async () => {
  const api = await apiPublica();
  try {
    const r = await api.get('/.netlify/functions/site-config');
    const catalogo = (await r.json()).catalog
      .filter((p) => p.visible !== false && p.status === 'publicado')
      .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
    ref = catalogo.find((p) => Object.hasOwn(VISUALES, p.id)) ?? null;
  } finally {
    await api.dispose();
  }
  if (!clave('principal') || !ref) return;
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
});

test.afterAll(async () => {
  if (original.length) await fijarStock(original);
});

const conClave = () => test.skip(!clave('principal'), 'Necesita la clave del rol principal para sembrar stock.');

// Edad aceptada y carrito vacío antes de cargar la página.
async function preparar(page) {
  await page.addInitScript(() => {
    localStorage.setItem('neblua_edad_v1', JSON.stringify({ aceptada: true, fecha: new Date().toISOString() }));
    localStorage.setItem('neblua-carrito-v1', '[]');
  });
}

// Espera a que la entrada termine (o no exista) y a que pase el reposo tras `load` (momentos de ScrollTrigger).
async function esperarReposo(page) {
  await page.waitForLoadState('load');
  await page.evaluate(
    () => new Promise((r) => (window.requestIdleCallback ? requestIdleCallback(() => r(), { timeout: 2000 }) : r())),
  );
  await page.waitForTimeout(2500);
}

const heroVisible = async (page) => {
  const hero = page.locator('.escaparate');
  await expect(hero.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(hero.getByRole('heading', { level: 1 })).toHaveText(/Otra\s*atmósfera\./i);
  await expect(page.locator('#heroFoto')).toBeVisible();
  await expect(hero.getByRole('link', { name: 'Ver catálogo' })).toBeVisible();
  await expect(hero.getByRole('link', { name: 'Compra 5+ por mayor' })).toBeVisible();
};

test('el hero muestra titular, foto y CTAs; marcas, destacados y Cómo comprar', async ({ page }) => {
  await preparar(page);
  await page.goto('/');
  await heroVisible(page);
  await expect(page.locator('#heroFoto')).toHaveAttribute('fetchpriority', 'high');
  await expect(page.locator('.escaparate .titulo')).toBeVisible();
  // Marcas reales del catálogo, enlazadas al catálogo filtrado.
  const marcas = page.locator('#marcasLista a');
  await expect(marcas.first()).toBeVisible();
  for (const href of await marcas.evaluateAll((as) => as.map((a) => a.getAttribute('href'))))
    expect(href).toMatch(/^\/catalogo\?marca=[^&]+$/);
  // Cómo comprar existe y es el destino del enlace de la cabecera.
  await expect(page.locator('#como-comprar')).toBeVisible();
  await expect(page.locator('#como-comprar li')).toHaveCount(3);
  // Destacados: tarjetas de producto que enlazan a su página.
  await expect(page.locator('#destacadosRejilla [data-prueba="tarjeta-producto"]').first()).toBeVisible();
  await page.locator('#marcasLista a').first().click();
  await expect(page).toHaveURL(/\/catalogo\?marca=/);
});

test('sin scroll horizontal a 320 y 375 px', async ({ page }) => {
  await preparar(page);
  for (const width of [320, 375]) {
    await page.setViewportSize({ width, height: 740 });
    await page.goto('/');
    await expect(page.locator('#destacadosRejilla [data-prueba="tarjeta-producto"]').first()).toBeVisible();
    expect(await sinScrollHorizontal(page), `${width} px`).toBe(true);
  }
});

test('"Agregar" del hero agrega el destacado y suma al contador', async ({ page }) => {
  conClave();
  expect(ref, 'referencia con foto recortada').toBeTruthy();
  await fijarStock(ref.flavors.map((sabor) => ({ id: ref.id, sabor, cantidad: 20 })));
  await preparar(page);
  await page.goto('/');
  await expect(page.locator('.escaparate')).toHaveAttribute('data-producto', ref.id);
  await expect(page.locator('#heroPrecio')).not.toBeEmpty();
  await prueba(page, 'agregar').click();
  if (ref.flavors.length > 1) {
    const selector = page.getByRole('dialog', { name: 'Elige el sabor' });
    await expect(selector).toBeVisible();
    await expect(selector.locator('.chip[aria-pressed="true"]')).toHaveCount(1);
    await selector.locator(`.chip[data-sabor="${ref.flavors[1].replace(/"/g, '\\"')}"]`).click();
    await selector.getByRole('button', { name: 'Agregar al carrito' }).click();
    await expect(selector).toBeHidden();
  }
  await expect(prueba(page, 'contador-carrito')).toHaveText('1');
  const guardado = await page.evaluate(() => JSON.parse(localStorage.getItem('neblua-carrito-v1')));
  expect(guardado).toEqual([
    { id: ref.id, flavor: ref.flavors.length > 1 ? ref.flavors[1] : ref.flavors[0], qty: 1, mode: 'normal' },
  ]);
});

test.describe('con movimiento', () => {
  test.use({ reducedMotion: 'no-preference' });
  test('hay exactamente 1 ScrollTrigger tras load y reposo', async ({ page }) => {
    await preparar(page);
    await page.goto('/');
    await esperarReposo(page);
    await expect.poll(() => page.evaluate(() => window.ScrollTrigger?.getAll().length)).toBe(1);
    await heroVisible(page);
    await expect(page.locator('html')).not.toHaveClass(/hero-espera/);
  });

  test('Compra 5+ se ve completa sin scroll y la ola corre al entrar a pantalla', async ({ page }) => {
    conClave();
    await fijarStock(ref.flavors.map((sabor) => ({ id: ref.id, sabor, cantidad: 10 })));
    await preparar(page);
    await page.goto('/');
    await esperarReposo(page);
    const escena = page.locator('.compra5-escena');
    await expect(page.locator('#compra5Unidades .compra5-unidad')).toHaveCount(5);
    await expect(page.locator('#compra5Mayor')).toContainText('por mayor');
    await expect(escena).not.toHaveClass(/compra5-ola/);
    await escena.scrollIntoViewIfNeeded();
    await expect(escena).toHaveClass(/compra5-ola/);
  });
});

test.describe('movimiento reducido', () => {
  test.use({ reducedMotion: 'reduce' });
  test('sin ScrollTriggers y todo visible y quieto', async ({ page }) => {
    await preparar(page);
    await page.goto('/');
    await heroVisible(page);
    await esperarReposo(page);
    expect(await page.evaluate(() => window.ScrollTrigger?.getAll().length ?? 0)).toBe(0);
    // Nada oculto por la espera ni a media entrada; la neblina, quieta a .75.
    const estado = await page.evaluate(() => ({
      titulo: getComputedStyle(document.querySelector('.escaparate .titulo')).visibility,
      pie: getComputedStyle(document.querySelector('.escaparate .pie')).visibility,
      capa: getComputedStyle(document.querySelector('.capa')).opacity,
    }));
    expect(estado).toEqual({ titulo: 'visible', pie: 'visible', capa: '0.75' });
  });
});

test.describe('sin JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('el hero y su foto se ven completos', async ({ page }) => {
    await page.goto('/');
    await heroVisible(page);
    await expect(page.locator('.escaparate .pie')).toBeVisible();
    expect(await page.locator('#heroFoto').evaluate((img) => img.complete && img.naturalWidth > 0)).toBe(true);
  });
});

test.describe('sin GSAP (/js/vendor/ bloqueado)', () => {
  test('el hero queda visible y "Agregar" funciona', async ({ page }) => {
    conClave();
    await fijarStock(ref.flavors.map((sabor) => ({ id: ref.id, sabor, cantidad: 20 })));
    const errores = [];
    page.on('pageerror', (e) => errores.push(e.message));
    await page.route('**/js/vendor/**', (r) => r.abort());
    await preparar(page);
    await page.goto('/');
    await heroVisible(page);
    await expect(page.locator('.escaparate .pie')).toBeVisible();
    await expect(page.locator('.escaparate')).toHaveAttribute('data-producto', ref.id);
    await prueba(page, 'agregar').click();
    if (ref.flavors.length > 1) {
      const selector = page.getByRole('dialog', { name: 'Elige el sabor' });
      await expect(selector).toBeVisible();
      await selector.getByRole('button', { name: 'Agregar al carrito' }).click();
    }
    await expect(prueba(page, 'contador-carrito')).toHaveText('1');
    expect(await page.evaluate(() => typeof window.gsap)).toBe('undefined');
    expect(errores).toEqual([]);
  });
});
