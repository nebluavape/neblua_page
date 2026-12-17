// Pausa de la rotación del hero (ADR-034): el mouse encima no la detiene, un clic tampoco; el foco de teclado en los
// controles sí; el botón deja quietos rotación, video y neblina hasta que la persona reanude (WCAG 2.2.2).
// Siembra stock en dos referencias del hero y lo devuelve a su valor original al terminar.
/* global window, document, localStorage -- los evaluate corren en el navegador */
import { test, expect } from '@playwright/test';
import { apiDe, apiPublica, accion, ver, clave, claveStock } from './ayudantes.js';
import { REFERENCIAS_HERO } from '../../js/tienda/hero-referencias.js';

const ESPERA_CAMBIO_MS = 9000;
const ESPERA_QUIETO_MS = 6000;
const ASENTAR_MS = 1400;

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
  if (!clave('principal')) return;
  const api = await apiPublica();
  let refs;
  try {
    const r = await api.get('/.netlify/functions/site-config');
    const porId = new Map((await r.json()).catalog.map((p) => [p.id, p]));
    refs = REFERENCIAS_HERO.slice(0, 2).map((id) => porId.get(id));
  } finally {
    await api.dispose();
  }
  const principal = await apiDe('principal');
  try {
    const { stock } = await ver(principal, 'inventory');
    original = refs.map((p) => ({
      id: p.id,
      sabor: p.flavors[0],
      cantidad: Number(stock?.[claveStock(p.id, p.flavors[0])]) || 0,
    }));
  } finally {
    await principal.dispose();
  }
  await fijarStock(original.map((f) => ({ ...f, cantidad: 20 })));
});

test.afterAll(async () => {
  if (original.length) await fijarStock(original);
});

test.beforeEach(() => {
  test.skip(!clave('principal'), 'Necesita la clave del rol principal para sembrar stock.');
});

async function abrir(page) {
  await page.addInitScript(() => {
    localStorage.setItem('neblua_edad_v1', JSON.stringify({ aceptada: true, fecha: new Date().toISOString() }));
    localStorage.setItem('neblua-carrito-v1', '[]');
  });
  await page.goto('/');
  await page.waitForLoadState('load');
}

const producto = (page) => page.locator('.escaparate').getAttribute('data-producto');
const botonPausa = (page) => page.getByRole('button', { name: 'Pausar la animación' });

async function controlesListos(page) {
  await expect(botonPausa(page)).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(ASENTAR_MS);
}

async function esperarCambio(page) {
  const inicial = await producto(page);
  await expect.poll(() => producto(page), { timeout: ESPERA_CAMBIO_MS }).not.toBe(inicial);
}

async function sigueQuieto(page) {
  await page.waitForTimeout(ASENTAR_MS);
  const inicial = await producto(page);
  await page.waitForTimeout(ESPERA_QUIETO_MS);
  expect(await producto(page)).toBe(inicial);
}

test('con el mouse encima del hero la rotación sigue', async ({ page }, info) => {
  test.skip(info.project.name !== 'escritorio', 'El puntero solo aplica en escritorio.');
  await abrir(page);
  await controlesListos(page);
  const hero = await page.locator('.escaparate').boundingBox();
  await page.mouse.move(hero.x + hero.width / 2, hero.y + hero.height / 3);
  await esperarCambio(page);
});

test('un clic con el mouse en los controles no pausa', async ({ page }, info) => {
  test.skip(info.project.name !== 'escritorio', 'El puntero solo aplica en escritorio.');
  await abrir(page);
  await controlesListos(page);
  await page.getByRole('button', { name: 'Producto siguiente' }).click();
  await page.waitForTimeout(ASENTAR_MS);
  await esperarCambio(page);
});

test('el foco de teclado en los controles pausa y al salir reanuda', async ({ page }, info) => {
  test.skip(info.project.name !== 'escritorio', 'El teclado solo aplica en escritorio.');
  await abrir(page);
  await controlesListos(page);
  let enControl = false;
  for (let i = 0; i < 40 && !enControl; i++) {
    await page.keyboard.press('Tab');
    enControl = await page.evaluate(() => Boolean(document.activeElement?.closest('.hero-control')));
  }
  expect(enControl).toBe(true);
  await sigueQuieto(page);
  await page.evaluate(() => document.activeElement.blur());
  await esperarCambio(page);
});

test('el botón deja quietos rotación, video y neblina hasta reanudar', async ({ page }) => {
  await abrir(page);
  await controlesListos(page);
  const boton = botonPausa(page);
  const caja = await boton.boundingBox();
  expect(caja.width).toBeGreaterThanOrEqual(44);
  expect(caja.height).toBeGreaterThanOrEqual(44);
  await expect(boton).toHaveAttribute('aria-pressed', 'false');

  await boton.click();
  await expect(boton).toHaveAttribute('aria-pressed', 'true');
  await sigueQuieto(page);
  expect(await page.locator('.humo video').evaluate((v) => v.paused)).toBe(true);
  const neblinaPausada = () =>
    page.evaluate(() => window.gsap.getTweensOf('.escaparate .capa').every((t) => t.paused()));
  expect(await neblinaPausada()).toBe(true);

  await boton.click();
  await expect(boton).toHaveAttribute('aria-pressed', 'false');
  expect(await page.locator('.humo video').evaluate((v) => v.paused)).toBe(false);
  expect(await neblinaPausada()).toBe(false);
  await page.mouse.move(0, 0);
  await page.evaluate(() => document.activeElement?.blur());
  await esperarCambio(page);
});

test('con movimiento reducido no hay botón de pausa y sí controles', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await abrir(page);
  await expect(page.getByRole('button', { name: 'Producto siguiente' })).toBeVisible({ timeout: 15_000 });
  await expect(botonPausa(page)).toHaveCount(0);
});
