import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { validarDestino } from '../scripts/semilla.mjs';

const ok = (url, extra = {}) => validarDestino({ url, env: {}, estadoNetlify: null, ...extra });

test('acepta destinos locales', () => {
  for (const url of ['http://localhost:8888', 'http://127.0.0.1:8888', 'http://[::1]:8888', 'http://localhost:9999']) {
    assert.equal(ok(url).ok, true, url);
  }
});

test('rechaza destinos remotos o engañosos', () => {
  for (const url of [
    'https://neblua-staging.netlify.app',
    'https://localhost:8888',
    'http://example.com',
    'http://localhost.evil.com:8888',
    'http://127.0.0.1.nip.io',
    'no es url',
  ]) {
    const r = ok(url);
    assert.equal(r.ok, false, url);
    assert.ok(r.motivo);
  }
});

test('rechaza variables de entorno de Netlify o remotas', () => {
  for (const v of ['E2E_BASE_URL', 'NETLIFY_SITE_ID', 'NETLIFY_AUTH_TOKEN', 'CONTEXT']) {
    assert.equal(validarDestino({ url: 'http://localhost:8888', env: { [v]: 'x' } }).ok, false, v);
  }
  assert.equal(validarDestino({ url: 'http://localhost:8888', env: { NETLIFY: 'true' } }).ok, false);
  assert.equal(validarDestino({ url: 'http://localhost:8888', env: { NETLIFY: 'false' } }).ok, true);
});

test('rechaza un repositorio vinculado a un sitio', () => {
  assert.equal(ok('http://localhost:8888', { estadoNetlify: { siteId: 'abc' } }).ok, false);
  assert.equal(ok('http://localhost:8888', { estadoNetlify: {} }).ok, true);
});

test('importar el módulo no ejecuta el script', () => {
  const salida = execFileSync(
    process.execPath,
    ['--input-type=module', '-e', "await import('./scripts/semilla.mjs'); console.log('importado')"],
    { encoding: 'utf8' },
  );
  assert.equal(salida.trim(), 'importado');
});
