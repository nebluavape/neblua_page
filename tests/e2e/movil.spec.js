// Móvil (375 px): sin scroll horizontal en la tienda ni en ninguna pestaña del panel.
import { test, expect } from '@playwright/test';
import {
  prueba,
  apiDe,
  cancelarSiPendiente,
  clave,
  crearPedido,
  elegirProductos,
  entrarTienda,
  motivoSinClave,
  sesionEnNavegador,
  sinScrollHorizontal,
  PAGINAS,
} from './ayudantes.js';

test.beforeEach(() => {
  test.skip(test.info().project.name !== 'movil-375', 'Solo aplica al proyecto móvil de 375 px.');
});

test('tienda sin scroll horizontal en todas las páginas', async ({ page }) => {
  await entrarTienda(page);
  expect(await page.evaluate('window.innerWidth')).toBe(375);
  await page.goto('/catalogo');
  await expect(prueba(page, 'tarjeta-producto').first()).toBeVisible();
  const { normal } = await elegirProductos();
  for (const ruta of [...PAGINAS, '/producto/' + normal.slug]) {
    await page.goto(ruta);
    expect(await sinScrollHorizontal(page), ruta).toBe(true);
  }
});

test('panel sin scroll horizontal en cada pestaña y en el detalle de un pedido', async ({ page, context }) => {
  test.skip(!clave('principal'), motivoSinClave('principal'));
  const principal = await apiDe('principal');
  const { normal } = await elegirProductos();
  let numero = '';
  try {
    await principal.post('/.netlify/functions/ops', {
      data: { action: 'stockBulk', modo: 'entrada', filas: [{ id: normal.id, sabor: normal.sabor, cantidad: 1 }] },
    });
    numero = (await crearPedido([{ ...normal, qty: 1 }])).numero;

    await sesionEnNavegador(context, 'principal');
    await page.goto('/admin.html');
    await expect(page.locator('#who')).toContainText('Principal');
    expect(await sinScrollHorizontal(page), 'inicio del panel').toBe(true);
    const pestanas = await page.locator('#nav button').allTextContents();
    expect(pestanas.length).toBeGreaterThanOrEqual(9);
    for (const nombre of pestanas) {
      await page.locator('#nav').getByRole('button', { name: nombre, exact: true }).click();
      await expect(page.locator('#nav').getByRole('button', { name: nombre, exact: true })).toHaveAttribute(
        'aria-current',
        'page',
      );
      await expect(page.locator('#view')).not.toContainText('Consultando registros guardados…');
      await expect(page.locator('#view h2').first()).toBeVisible();
      expect(await sinScrollHorizontal(page), 'pestaña ' + nombre).toBe(true);
    }

    await page.locator('#nav').getByRole('button', { name: 'Pedidos', exact: true }).click();
    await page.getByLabel('Buscar por código').fill(numero);
    await page.locator('article.order').first().getByRole('button', { name: 'Ver detalle' }).click();
    await expect(page.getByRole('heading', { name: numero })).toBeVisible();
    expect(await sinScrollHorizontal(page), 'detalle del pedido').toBe(true);
  } finally {
    await cancelarSiPendiente(principal, numero);
    await principal.dispose();
  }
});
