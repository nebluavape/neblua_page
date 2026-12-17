// Carga de hojas de la tienda (Fase 2): css/tienda.css (V30) se retiró en el cierre (S09); pie, búsqueda y
// verificación de edad viven en css/paginas/globales.css, y toda página carga componentes.css (toast de js/motion.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(join(root, f), 'utf8');

test('cabeza.html carga base, componentes y globales, y ninguna página carga tienda.css', () => {
  const cabeza = read('parciales/cabeza.html');
  for (const hoja of ['/css/base.css', '/css/componentes.css', '/css/paginas/globales.css'])
    assert.ok(cabeza.includes(`href="${hoja}"`), `falta ${hoja} en cabeza.html`);
  assert.ok(cabeza.indexOf('/css/base.css') < cabeza.indexOf('/css/componentes.css'), 'base.css va primero');
  const html = [
    'parciales/cabeza.html',
    ...readdirSync(join(root, 'paginas')).map((f) => 'paginas/' + f),
    ...readdirSync(join(root, 'parciales')).map((f) => 'parciales/' + f),
  ];
  for (const f of html) assert.doesNotMatch(read(f), /href="[^"]*tienda\.css"/, f);
  assert.equal(existsSync(join(root, 'css/tienda.css')), false, 'css/tienda.css se retiró');
});

test('base.css oculta [hidden] en toda la tienda (antes lo hacía tienda.css)', () => {
  assert.match(read('css/base.css'), /\[hidden\]\s*\{\s*display:\s*none\s*!important;?\s*\}/);
});

test('ningún parcial conserva el #toast viejo', () => {
  for (const p of ['cabecera', 'globales', 'pie']) assert.doesNotMatch(read(`parciales/${p}.html`), /id="toast"/);
});
