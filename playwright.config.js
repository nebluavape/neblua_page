// Configuración de Playwright para los E2E de la Fase 1 (checkpoint 1C).
// Arranca `netlify dev` (funciones y Blobs locales) y corre la suite en escritorio y en móvil de 375 px.
import { defineConfig, devices } from '@playwright/test';

// E2E_BASE_URL apunta la suite a un sitio desplegado (staging); sin ella, a `netlify dev` local.
const BASE_URL = (process.env.E2E_BASE_URL || 'http://localhost:8888').replace(/\/+$/, '');

export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: '**/*.spec.js',
  // Los tests comparten el inventario de los Blobs locales: uno a la vez y en orden.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  forbidOnly: !!process.env.CI,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: BASE_URL,
    locale: 'es-CO',
    timezoneId: 'America/Bogota',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'escritorio', use: { ...devices['Desktop Chrome'] } },
    // Móvil con Chromium (los presets de iPhone usan WebKit): ancho de 375 px.
    { name: 'movil-375', use: { ...devices['Pixel 5'], viewport: { width: 375, height: 812 } } },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: 'node scripts/build.mjs && npx netlify dev --offline --port 8888',
        url: BASE_URL,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
        // Límite de pedidos por IP y hora (por defecto 8): la suite crea más que eso.
        env: { NEBLUA_PEDIDOS_POR_HORA: '1000' },
      },
});
