// Tests de tokens y CSS base (Fase 2, TASK-002): DESIGN.md §2.1 vs css/base.css, colores fuera de :root, foco y fuentes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFileSync(join(root, file), 'utf8');
const { RUTAS, ensamblar } = await import('../scripts/build.mjs');

const base = read('css/base.css');

// Archivos CSS de diseño que existan (componentes y una por página)
const archivosCss = ['css/base.css', 'css/componentes.css']
  .concat(
    existsSync(join(root, 'css/paginas'))
      ? readdirSync(join(root, 'css/paginas'))
          .filter((f) => f.endsWith('.css'))
          .map((f) => 'css/paginas/' + f)
      : [],
  )
  .filter((f) => existsSync(join(root, f)));

// Quita comentarios y los bloques :root (con llaves anidadas no hay en :root)
const sinComentarios = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const sinRoot = (css) => sinComentarios(css).replace(/:root\s*\{[^}]*\}/g, '');

test('cada token de DESIGN.md §2.1 existe en css/base.css con el mismo valor', () => {
  const filas = read('DESIGN.md')
    .split('\n')
    .filter((l) => l.startsWith('| `--'));
  const tokens = filas
    .map((l) => l.split('|').map((c) => c.trim()))
    .map((c) => ({ nombre: c[1].replace(/`/g, ''), valor: c[2].replace(/`/g, '') }))
    .filter((t) => /^#[0-9a-f]{6}$/i.test(t.valor) || t.valor === 'por producto');
  assert.ok(tokens.length >= 18, 'no se leyó la tabla de §2.1');
  const root = base.match(/:root\s*\{([^}]*)\}/)[1];
  for (const { nombre, valor } of tokens) {
    const m = root.match(new RegExp(`${nombre}:\\s*([^;]+);`));
    assert.ok(m, `falta ${nombre} en base.css`);
    if (valor !== 'por producto') assert.equal(m[1].trim().toLowerCase(), valor.toLowerCase(), nombre);
  }
});

for (const archivo of archivosCss) {
  test(`${archivo}: sin colores literales fuera de :root`, () => {
    const css = sinRoot(read(archivo))
      .replace(/rgb\(0 0 0 \/ [^)]*\)/g, '')
      .replace(/rgb\(3 7 13 \/ 0\.72\)/g, '');
    assert.doesNotMatch(css, /#[0-9a-fA-F]{3,8}\b/, 'color hex fuera de :root');
    assert.doesNotMatch(css, /\b(rgba?|hsla?)\(/, 'rgb()/rgba()/hsl() fuera de :root');
  });

  test(`${archivo}: outline none solo con :focus-visible en el mismo archivo`, () => {
    const css = sinComentarios(read(archivo));
    if (/outline:\s*(none|0)\b/.test(css)) assert.match(css, /:focus-visible/, 'outline sin :focus-visible');
  });
}

test('ninguna página ensamblada pide Google Fonts', () => {
  const parciales = Object.fromEntries(
    readdirSync(join(root, 'parciales')).map((f) => [f.replace(/\.html$/, ''), read('parciales/' + f)]),
  );
  for (const f of Object.keys(RUTAS)) {
    const html = ensamblar(read('paginas/' + f), parciales, f);
    assert.doesNotMatch(html, /fonts\.googleapis\.com|fonts\.gstatic\.com/, f);
    assert.match(html, /href="\/css\/base\.css"/, `${f} no carga base.css`);
  }
});

test('los woff2 que referencia base.css existen', () => {
  const urls = [...base.matchAll(/url\('(\/assets\/fuentes\/[^']+\.woff2)'\)/g)].map((m) => m[1]);
  assert.equal(new Set(urls).size, 3);
  for (const u of urls) assert.ok(existsSync(join(root, u.slice(1))), `no existe ${u}`);
});
