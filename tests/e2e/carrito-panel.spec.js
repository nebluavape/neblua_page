// Cabecera y panel / hoja del carrito (Fase 2, TASK-004): contador desde localStorage en las 7 páginas, apertura con
// el botón, cierre con Esc, clic en el fondo y arrastre (móvil), foco de vuelta, vaciar con confirmación, enlace de
// la página actual, menú móvil y el mismo comportamiento sin GSAP.
/* global window, document, localStorage -- los evaluate y addInitScript corren en el navegador */
import { setTimeout } from 'node:timers';
import { test, expect } from '@playwright/test';
import { elegirProductos, prueba, sembrar, apiDe, clave, agregarDesdeProducto } from './ayudantes.js';

const CLAVE_CARRITO = 'neblua-carrito-v1';
let productos;

test.beforeAll(async () => {
  productos = await elegirProductos();
});

// Edad aceptada y carrito sembrado en localStorage antes de cargar la página.
async function preparar(page, carrito) {
  await page.addInitScript(
    ([claveCarrito, items]) => {
      localStorage.setItem('neblua_edad_v1', JSON.stringify({ aceptada: true, fecha: new Date().toISOString() }));
      if (items) localStorage.setItem(claveCarrito, JSON.stringify(items));
    },
    [CLAVE_CARRITO, carrito],
  );
}

const dosDelNormal = () => [{ id: productos.normal.id, flavor: productos.normal.sabor, qty: 2, mode: 'normal' }];
const movil = () => test.info().project.name === 'movil-375';
const abierto = (page) => page.evaluate(() => document.querySelector('#panelCarrito').open);

async function abrir(page) {
  await prueba(page, 'abrir-carrito').click();
  await expect(prueba(page, 'panel-carrito')).toBeVisible();
  // Espera a que termine la entrada (GSAP o corte directo).
  await page.waitForTimeout(500);
}

test('el contador refleja el carrito guardado en las 7 páginas', async ({ page }) => {
  await preparar(page, dosDelNormal());
  const rutas = ['/', '/catalogo', '/producto/' + productos.normal.slug, '/mayoristas', '/pedido', '/privacidad'];
  for (const ruta of [...rutas, '/no-existe']) {
    await page.goto(ruta);
    await expect(prueba(page, 'contador-carrito'), ruta).toHaveText('2');
    await expect(prueba(page, 'contador-carrito'), ruta).toBeVisible();
    await expect(prueba(page, 'abrir-carrito'), ruta).toHaveAccessibleName(/Abrir carrito \(2 unidades\)/);
  }
});

test('con el carrito vacío el contador dice 0 y no se ve', async ({ page }) => {
  await preparar(page, []);
  await page.goto('/catalogo');
  await expect(prueba(page, 'contador-carrito')).toHaveText('0');
  await expect(prueba(page, 'contador-carrito')).toBeHidden();
});

test('abre con el botón, muestra la línea y el total, Esc cierra y el foco vuelve al botón', async ({ page }) => {
  await preparar(page, dosDelNormal());
  await page.goto('/catalogo');
  await abrir(page);
  const lineas = prueba(page, 'linea-carrito');
  await expect(lineas).toHaveCount(1);
  await expect(lineas).toContainText(productos.normal.sabor);
  await expect(lineas).toContainText('Catálogo');
  await expect(prueba(page, 'unidades-carrito')).toHaveText('2');
  await expect(prueba(page, 'total-carrito')).toHaveText('$' + (2 * productos.normal.precio).toLocaleString('es-CO'));
  await expect(page.getByRole('heading', { name: 'Tu carrito (2)' })).toBeVisible();
  await expect(prueba(page, 'hacer-pedido')).toHaveAttribute('href', '/pedido');
  await expect(prueba(page, 'hacer-pedido')).not.toHaveAttribute('aria-disabled', 'true');
  // Foco atrapado: Tab no sale del panel.
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Tab');
    expect(
      await page.evaluate(() => {
        const a = document.activeElement;
        return a === document.body || document.querySelector('#panelCarrito').contains(a);
      }),
    ).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(prueba(page, 'panel-carrito')).toBeHidden();
  await expect(prueba(page, 'abrir-carrito')).toBeFocused();
});

test('el stepper suma y resta con las reglas de carrito.js', async ({ page }) => {
  await preparar(page, dosDelNormal());
  await page.goto('/catalogo');
  await abrir(page);
  const linea = prueba(page, 'linea-carrito');
  await linea.getByRole('button', { name: /Sumar una unidad/ }).click();
  await expect(linea.locator('output')).toHaveText('3');
  await expect(prueba(page, 'contador-carrito')).toHaveText('3');
  // El foco se queda en el mismo botón tras volver a pintar.
  await expect(linea.getByRole('button', { name: /Sumar una unidad/ })).toBeFocused();
  await linea.getByRole('button', { name: /Restar una unidad/ }).click();
  await expect(linea.locator('output')).toHaveText('2');
  expect(await page.evaluate((k) => JSON.parse(localStorage.getItem(k))[0].qty, CLAVE_CARRITO)).toBe(2);
});

test('un clic en el fondo cierra el panel y el foco vuelve al botón', async ({ page }) => {
  await preparar(page, dosDelNormal());
  await page.goto('/mayoristas');
  await abrir(page);
  // Fuera de la caja: a la izquierda en escritorio, arriba de la hoja en móvil.
  await page.mouse.click(movil() ? 180 : 60, movil() ? 30 : 400);
  await expect(prueba(page, 'panel-carrito')).toBeHidden();
  await expect(prueba(page, 'abrir-carrito')).toBeFocused();
});

test('un clic dentro de la caja no cierra el panel', async ({ page }) => {
  await preparar(page, dosDelNormal());
  await page.goto('/catalogo');
  await abrir(page);
  await page.getByRole('heading', { name: 'Tu carrito (2)' }).click();
  await page.waitForTimeout(400);
  expect(await abierto(page)).toBe(true);
});

test('vaciar pide confirmación; Cancelar conserva y Vaciar deja el carrito vacío', async ({ page }) => {
  await preparar(page, dosDelNormal());
  await page.goto('/catalogo');
  await abrir(page);
  const confirmar = page.getByRole('dialog', { name: '¿Vaciar el carrito?' });
  await page.getByRole('button', { name: 'Vaciar carrito' }).click();
  await expect(confirmar).toBeVisible();
  await confirmar.getByRole('button', { name: 'Cancelar' }).click();
  await expect(confirmar).toBeHidden();
  await expect(prueba(page, 'linea-carrito')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Vaciar carrito' })).toBeFocused();

  await page.getByRole('button', { name: 'Vaciar carrito' }).click();
  await confirmar.getByRole('button', { name: 'Vaciar', exact: true }).click();
  await expect(confirmar).toBeHidden();
  await expect(prueba(page, 'linea-carrito')).toHaveCount(0);
  await expect(prueba(page, 'panel-carrito')).toContainText('Tu carrito está vacío.');
  await expect(prueba(page, 'panel-carrito').getByRole('link', { name: 'Ver catálogo' })).toBeVisible();
  await expect(prueba(page, 'contador-carrito')).toHaveText('0');
  await expect(prueba(page, 'hacer-pedido')).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByRole('button', { name: 'Cerrar carrito' })).toBeFocused();
  expect(await page.evaluate((k) => localStorage.getItem(k), CLAVE_CARRITO)).toBe('[]');
  // "Hacer pedido" deshabilitado no navega.
  await prueba(page, 'hacer-pedido').click({ force: true });
  await page.waitForTimeout(300);
  await expect(page).toHaveURL(/\/catalogo$/);
});

test('aria-current marca Catálogo y Mayoristas; el inicio y el producto no marcan ninguno', async ({ page }) => {
  await preparar(page, []);
  const actual = (p) => p.locator('.cabecera-nav [aria-current="page"]');
  await page.goto('/catalogo');
  await expect(actual(page)).toHaveText('Catálogo');
  await expect(page.locator('.menu-movil-nav [aria-current="page"]')).toHaveText('Catálogo');
  await page.goto('/mayoristas');
  await expect(actual(page)).toHaveText('Mayoristas');
  for (const ruta of ['/', '/producto/' + productos.normal.slug]) {
    await page.goto(ruta);
    await expect(prueba(page, 'contador-carrito')).toHaveText('0');
    await expect(actual(page)).toHaveCount(0);
  }
});

test('la cabecera gana su borde inferior al hacer scroll', async ({ page }) => {
  await preparar(page, []);
  await page.goto('/catalogo');
  const cabecera = page.locator('[data-cabecera]');
  await expect(cabecera).not.toHaveClass(/cabecera-con-scroll/);
  await expect(prueba(page, 'tarjeta-producto').first()).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 400));
  await expect(cabecera).toHaveClass(/cabecera-con-scroll/);
});

test.describe('móvil', () => {
  test.beforeEach(() => {
    test.skip(!movil(), 'Solo aplica al proyecto móvil de 375 px.');
  });

  test('el menú abre con su botón, muestra la nav y Esc lo cierra', async ({ page }) => {
    await preparar(page, []);
    await page.goto('/catalogo');
    await expect(page.locator('.cabecera-nav')).toBeHidden();
    await page.getByRole('button', { name: 'Abrir menú' }).click();
    const menu = page.getByRole('dialog', { name: 'Menú' });
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('link', { name: 'Mayoristas' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(page.getByRole('button', { name: 'Abrir menú' })).toBeFocused();
  });

  test('arrastrar la hoja hacia abajo la cierra; un arrastre corto la devuelve', async ({ page }) => {
    await preparar(page, dosDelNormal());
    await page.goto('/catalogo');
    await abrir(page);
    const caja = await page.locator('[data-panel-caja]').boundingBox();
    expect(Math.round(caja.height)).toBe(Math.round(812 * 0.88));
    const asa = await page.locator('[data-arrastre]').boundingBox();
    const x = asa.x + asa.width / 2,
      y = asa.y + 20;

    // Corto (menos del 30 % y lento): vuelve a su sitio.
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + 60, { steps: 12 });
    await page.mouse.up();
    await page.waitForTimeout(500);
    expect(await abierto(page)).toBe(true);
    expect(await page.locator('[data-panel-caja]').evaluate((el) => el.style.translate)).toBe('');

    // Largo (más del 30 %): se cierra.
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + caja.height * 0.4, { steps: 20 });
    await page.mouse.up();
    await expect(prueba(page, 'panel-carrito')).toBeHidden();
    await expect(prueba(page, 'abrir-carrito')).toBeFocused();
  });
});

test.describe('sin GSAP (vendor bloqueado)', () => {
  test('abre, cierra con Esc y con el fondo, y vacía con confirmación', async ({ page }) => {
    const errores = [];
    page.on('pageerror', (e) => errores.push(e.message));
    await page.route('**/js/vendor/**', (r) => r.abort());
    await preparar(page, dosDelNormal());
    await page.goto('/catalogo');
    await abrir(page);
    await page.keyboard.press('Escape');
    await expect(prueba(page, 'panel-carrito')).toBeHidden();
    await expect(prueba(page, 'abrir-carrito')).toBeFocused();
    await abrir(page);
    await page.mouse.click(movil() ? 180 : 60, movil() ? 30 : 400);
    await expect(prueba(page, 'panel-carrito')).toBeHidden();
    await abrir(page);
    await page.getByRole('button', { name: 'Vaciar carrito' }).click();
    await page
      .getByRole('dialog', { name: '¿Vaciar el carrito?' })
      .getByRole('button', { name: 'Vaciar', exact: true })
      .click();
    await expect(prueba(page, 'contador-carrito')).toHaveText('0');
    await expect(prueba(page, 'panel-carrito')).toContainText('Tu carrito está vacío.');
    expect(errores).toEqual([]);
  });
});

test.describe('agregar desde una tarjeta', () => {
  test.beforeAll(async () => {
    test.skip(!clave('principal'), 'Necesita la clave del rol principal para sembrar stock.');
    const principal = await apiDe('principal');
    try {
      await sembrar(principal, productos);
    } finally {
      await principal.dispose();
    }
  });

  test('agrega con toast, sin abrir el panel, y sin vuelo con movimiento reducido', async ({ page }) => {
    await preparar(page, []);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/producto/' + productos.normal.slug);
    await agregarDesdeProducto(page, productos.normal.sabor);
    await expect(prueba(page, 'contador-carrito')).toHaveText('1');
    await expect(page.locator('.toasts .toast')).toContainText('Agregado: ');
    await expect(page.locator('.toasts .toast')).toContainText(productos.normal.sabor);
    expect(await page.locator('.vuelo-copia').count()).toBe(0);
    expect(await abierto(page)).toBe(false);
  });

  test('con movimiento hace el vuelo al botón del carrito', async ({ page }) => {
    await preparar(page, []);
    await page.goto('/producto/' + productos.normal.slug);
    // Precarga de motion.js + GSAP (en reposo) antes de agregar.
    await expect.poll(() => page.evaluate(() => typeof window.gsap?.to)).toBe('function');
    await agregarDesdeProducto(page, productos.normal.sabor);
    await expect(page.locator('.vuelo-copia')).toHaveCount(1);
    await expect(page.locator('.vuelo-copia')).toHaveCount(0, { timeout: 3000 });
    await expect(prueba(page, 'contador-carrito')).toHaveText('1');
    expect(await abierto(page)).toBe(false);
  });
});

// Sin la capa de movimiento: js/motion.js y GSAP bloqueados. Todo funciona con el respaldo local de panel-carrito.js.
test.describe('sin js/motion.js (bloqueado)', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/js/motion.js', (r) => r.abort());
    await page.route('**/js/vendor/**', (r) => r.abort());
  });

  test('abre, cierra con Esc y con el fondo, y vacía con confirmación', async ({ page }) => {
    const errores = [];
    page.on('pageerror', (e) => errores.push(e.message));
    await preparar(page, dosDelNormal());
    await page.goto('/catalogo');
    await abrir(page);
    await page.keyboard.press('Escape');
    await expect(prueba(page, 'panel-carrito')).toBeHidden();
    await expect(prueba(page, 'abrir-carrito')).toBeFocused();
    await abrir(page);
    await page.mouse.click(movil() ? 180 : 60, movil() ? 30 : 400);
    await expect(prueba(page, 'panel-carrito')).toBeHidden();
    await expect(prueba(page, 'abrir-carrito')).toBeFocused();
    await abrir(page);
    await page.getByRole('button', { name: 'Vaciar carrito' }).click();
    const confirmar = page.getByRole('dialog', { name: '¿Vaciar el carrito?' });
    await expect(confirmar).toBeVisible();
    await confirmar.getByRole('button', { name: 'Vaciar', exact: true }).click();
    await expect(confirmar).toBeHidden();
    await expect(prueba(page, 'contador-carrito')).toHaveText('0');
    await expect(prueba(page, 'panel-carrito')).toContainText('Tu carrito está vacío.');
    await expect(prueba(page, 'panel-carrito').getByRole('link', { name: 'Ver catálogo' })).toBeVisible();
    expect(errores).toEqual([]);
  });

  test('el menú móvil abre y cierra', async ({ page }) => {
    test.skip(!movil(), 'Solo aplica al proyecto móvil de 375 px.');
    await preparar(page, []);
    await page.goto('/catalogo');
    await page.getByRole('button', { name: 'Abrir menú' }).click();
    const menu = page.getByRole('dialog', { name: 'Menú' });
    await expect(menu).toBeVisible();
    await menu.getByRole('button', { name: 'Cerrar menú' }).click();
    await expect(menu).toBeHidden();
    await page.getByRole('button', { name: 'Abrir menú' }).click();
    await expect(menu).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
  });

  test('agregar desde /producto/<slug> suma al contador', async ({ page }) => {
    test.skip(!clave('principal'), 'Necesita la clave del rol principal para sembrar stock.');
    const principal = await apiDe('principal');
    try {
      await sembrar(principal, productos);
    } finally {
      await principal.dispose();
    }
    await preparar(page, []);
    await page.goto('/producto/' + productos.normal.slug);
    await agregarDesdeProducto(page, productos.normal.sabor);
    await expect(prueba(page, 'contador-carrito')).toHaveText('1');
    // Sin motion.js el aviso se anuncia en el status sr-only.
    await expect(page.locator('#cart-feedback')).toContainText('Agregado: ');
    expect(await abierto(page)).toBe(false);
  });
});

// Red lenta: js/motion.js tarda 3 s. El panel no lo espera (respaldo a los 400 ms) y, cuando el módulo llega, el
// cierre con el módulo real funciona sobre un panel abierto con el respaldo.
test.describe('js/motion.js lento (3 s)', () => {
  test('el panel abre en menos de 1 s y luego cierra y reabre con el módulo real', async ({ page }) => {
    await page.route('**/js/motion.js', async (r) => {
      await new Promise((listo) => setTimeout(listo, 3000));
      await r.continue();
    });
    await preparar(page, dosDelNormal());
    await page.goto('/catalogo');
    await expect(prueba(page, 'contador-carrito')).toHaveText('2');
    const inicio = Date.now();
    await prueba(page, 'abrir-carrito').click();
    await expect(prueba(page, 'panel-carrito')).toBeVisible({ timeout: 1000 });
    expect(Date.now() - inicio).toBeLessThan(1000);

    // Llega el módulo real (y con él GSAP): el panel abierto con el respaldo se cierra con cerrarPanel real.
    await expect.poll(() => page.evaluate(() => typeof window.gsap?.to), { timeout: 10000 }).toBe('function');
    await page.keyboard.press('Escape');
    await expect(prueba(page, 'panel-carrito')).toBeHidden();
    await expect(prueba(page, 'abrir-carrito')).toBeFocused();

    // Reabre con el módulo real: la caja vuelve a quedar dentro de la pantalla.
    await abrir(page);
    const caja = await page.locator('[data-panel-caja]').boundingBox();
    const ancho = page.viewportSize().width;
    expect(caja.x).toBeGreaterThanOrEqual(0);
    expect(caja.x + caja.width).toBeLessThanOrEqual(ancho + 1);
    await page.getByRole('button', { name: 'Cerrar carrito' }).click();
    await expect(prueba(page, 'panel-carrito')).toBeHidden();
  });
});
