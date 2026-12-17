// Tests de humo: estructura de archivos, mensajes de WhatsApp y carga de funciones.
// Los tests E2E con Playwright llegan en la Fase 1.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFileSync(join(root, file), 'utf8');
const { RUTAS, ensamblar } = await import('../scripts/build.mjs');

// Páginas de la tienda ya ensambladas con sus parciales (lo mismo que publica el build), por archivo fuente.
const parciales = Object.fromEntries(
  readdirSync(join(root, 'parciales')).map((f) => [f.replace(/\.html$/, ''), read('parciales/' + f)]),
);
const paginas = Object.fromEntries(Object.keys(RUTAS).map((f) => [f, ensamblar(read('paginas/' + f), parciales, f)]));
const htmlDe = (pagina) => (pagina === 'admin.html' ? read(pagina) : paginas[pagina]);

for (const page of [...Object.keys(RUTAS), 'admin.html']) {
  test(`${page} solo enlaza CSS y JS locales que existen`, () => {
    const html = htmlDe(page);
    const refs = [...html.matchAll(/(?:href|src)="\/?((?:css|js)\/[^"]+)"/g)].map((m) => m[1]);
    assert.ok(
      refs.some((r) => r.endsWith('.css')),
      'falta la hoja de estilos',
    );
    assert.ok(
      refs.some((r) => r.endsWith('.js')),
      'falta el módulo JS',
    );
    for (const ref of refs) assert.ok(existsSync(join(root, ref)), `no existe ${ref}`);
    assert.doesNotMatch(html, /<style>|<script>(?!<\/script>)/, 'quedó CSS o JS en línea');
  });
}

test('mensajePedido arma el texto exacto de la §5, sin datos personales', async () => {
  const { mensajePedido } = await import('../js/tienda/whatsapp.js');
  const order = {
    numero: 'NV-261026-A1B2C3',
    total: 155000,
    expiraEn: '2026-10-27T20:00:00.000Z',
    items: [
      { marca: 'LOST MARY', modelo: 'OS5000', sabor: 'Mexican Mango', modo: 'bulk', cantidad: 5, subtotal: 115000 },
      { marca: 'DEATH ROW', modelo: 'Death Row 5000', sabor: 'Lush Ice', modo: 'normal', cantidad: 2, subtotal: 40000 },
    ],
  };
  assert.equal(
    mensajePedido(order),
    'Pedido NV-261026-A1B2C3\n' +
      '• LOST MARY OS5000 · Mexican Mango × 5 (Compra 5+)\n' +
      '• DEATH ROW 5000 · Lush Ice × 2\n' +
      'Total: $155.000',
  );
  assert.equal(
    mensajePedido({
      numero: 'NV-261026-ZZZZZZ',
      total: 41000,
      items: [{ marca: 'SNOOPY', modelo: 'Snoopysmoke 15K', sabor: 'Cherry Coke Ice', modo: 'normal', cantidad: 1 }],
    }),
    'Pedido NV-261026-ZZZZZZ\n• Snoopysmoke 15K · Cherry Coke Ice × 1\nTotal: $41.000',
  );
});

test('waLink arma el enlace solo con un número válido', async () => {
  const { waLink } = await import('../js/tienda/whatsapp.js');
  assert.equal(waLink('570000000000', 'a b'), 'https://wa.me/570000000000?text=a%20b');
  assert.equal(waLink('', 'hola'), '');
  assert.equal(waLink('abc', 'hola'), '');
  assert.equal(waLink(undefined, 'hola'), '');
});

test('whatsapp.js ya no exporta el número fijo ni los mensajes viejos', async () => {
  const mod = await import('../js/tienda/whatsapp.js');
  for (const name of ['WHATSAPP_NUMBER', 'orderMessage', 'orderPaidMessage', 'bulkMessage'])
    assert.equal(name in mod, false, name);
});

test('el catálogo acepta solo fotos con los patrones del contrato', async () => {
  const { safePhoto } = await import('../js/tienda/catalogo.js');
  assert.equal(safePhoto('/assets/catalogo/mo.webp'), '/assets/catalogo/mo.webp');
  assert.equal(safePhoto('/assets/catalogo/mo.jpg'), '/assets/catalogo/mo.webp');
  assert.equal(safePhoto('/assets/compras5/os.webp'), '/assets/compras5/os.webp');
  assert.equal(safePhoto('/assets/compras5/os.jpg'), '/assets/compras5/os.jpg');
  assert.equal(safePhoto('/assets/marca/logo.webp'), '/assets/marca/logo.webp');
  assert.equal(safePhoto('/assets/catalogo/mo.png'), '/assets/catalogo/mo.png');
  assert.equal(safePhoto('/assets/catalogo/mo.jpeg'), '/assets/catalogo/mo.webp');
  const key = '/.netlify/functions/media?key=123e4567-e89b-12d3-a456-426614174000';
  assert.equal(safePhoto(key), key);
  assert.equal(safePhoto('data:image/png;base64,iVBORw0KGgo='), 'data:image/png;base64,iVBORw0KGgo=');
  for (const bad of [
    'javascript:alert(1)',
    'https://example.com/a.webp',
    '/assets/catalogo/mo.webp" onerror="x',
    '/assets/../admin.html',
    '/assets/otra/mo.webp',
    '/assets/catalogo/mo.gif',
    'data:image/svg+xml;base64,PHN2Zz4=',
    '/.netlify/functions/media?key=abc',
    '',
    null,
  ])
    assert.equal(safePhoto(bad), '', String(bad));
});

test('el catálogo separa precios normales y Compra 5+ y conserva los agotados', async () => {
  const { loadCatalog, catalog, BY_ID, BULK_META, bulkIds } = await import('../js/tienda/catalogo.js');
  loadCatalog({
    catalog: [
      { id: 'b', brand: 'B', model: 'M2', price: 20000, flavors: ['x'], status: 'agotado', order: 2 },
      {
        id: 'a',
        brand: 'A',
        model: 'M1',
        price: 10000,
        flavors: ['y', 'z'],
        sample: 'z',
        status: 'publicado',
        order: 1,
      },
      { id: 'c', brand: 'C', model: 'M3', price: 0, flavors: ['x'], status: 'publicado' },
      { id: 'd', brand: 'D', model: 'M4', price: 5000, flavors: ['x'], status: 'borrador' },
    ],
    cards: [{ id: 'a', brand: 'A', model: 'M1', price: 8000, flavors: ['y'], status: 'publicado' }],
  });
  assert.deepEqual(
    catalog.map((p) => p.id),
    ['a', 'b'],
  );
  assert.equal(BY_ID.a.price, 10000);
  assert.equal(BY_ID.a.sample, 'z');
  assert.equal(BY_ID.b.status, 'agotado');
  assert.equal(BULK_META.a.price, 8000);
  assert.deepEqual(bulkIds, ['a']);
  assert.equal('physical' in BY_ID.a, false);
});

test('la tienda ya no define brandLinkName (lo reemplaza js/comun/formato.js)', async () => {
  const mod = await import('../js/tienda/catalogo.js');
  assert.equal('brandLinkName' in mod, false);
});

// Archivos (también en subcarpetas, p. ej. js/admin/vistas) de cada directorio.
const archivos = (d) =>
  readdirSync(join(root, d), { recursive: true })
    .map((f) => d + '/' + f)
    .filter((f) => statSync(join(root, f)).isFile());
const fuentesHtml = [...['paginas', 'parciales'].flatMap(archivos), 'admin.html'];
const statics = [...fuentesHtml, ...['css', 'js/comun', 'js/tienda', 'js/admin'].flatMap(archivos)];

// Archivos de la tienda (el panel lo revisa su propio checkpoint).
const tienda = [...['paginas', 'parciales', 'js/comun', 'js/tienda'].flatMap(archivos)];
const todasLasPaginas = Object.values(paginas).join('\n');

test('ningún número de WhatsApp o teléfono fijo en las páginas ni en js de la tienda', () => {
  for (const file of tienda) {
    const text = read(file);
    assert.doesNotMatch(text, /wa\.me\/\d/, file);
    const phones = [...text.matchAll(/(?<!\d)(?:\+?57[\s-]?)?3\d{2}[\s-]?\d{3}[\s-]?\d{4}(?!\d)/g)].map((m) => m[0]);
    // Única excepción: el placeholder de ejemplo del formulario.
    assert.deepEqual(
      phones.filter((p) => p !== '300 000 0000'),
      [],
      file,
    );
  }
});

test('la tienda ya no trae comprobantes, seguimiento, cotización por tarjeta ni pasos 1-2-3', () => {
  const html = todasLasPaginas;
  for (const gone of [
    'orderProof',
    'lastOrder',
    'data-bulk-quote',
    'orderIpaid',
    'orderCopyNequi',
    'orderTrack',
    'data-quick-step',
    'offlineDemo',
  ])
    assert.ok(!html.includes(gone), gone);
});

test('el checkout tiene el formulario mínimo y el campo opcional de indicaciones', () => {
  const html = paginas['pedido.html'];
  for (const name of ['nombre', 'celular', 'ciudad', 'direccion', 'adulto', 'privacidad', 'website'])
    assert.match(html, new RegExp('name="' + name + '"'), name);
  assert.match(html, /name="indicaciones"[^>]*maxlength="160"/);
  for (const name of ['correo', 'departamento', 'barrio', 'telefono'])
    assert.doesNotMatch(html, new RegExp('name="' + name + '"'), name);
});

test('cada página ensamblada pesa menos de 100 KB', () => {
  for (const [f, html] of Object.entries(paginas)) assert.ok(Buffer.byteLength(html) < 100 * 1024, f);
});

test('la tienda no usa alert(), confirm() ni prompt()', () => {
  for (const file of tienda.filter((f) => f.endsWith('.js')))
    assert.doesNotMatch(read(file), /\b(?:alert|confirm|prompt)\(/, file);
});

test('la tienda no tiene el flotante viejo de la V30, nota de Medellín ni comprobantes en privacidad', () => {
  assert.doesNotMatch(todasLasPaginas, /class="whatsapp"/);
  assert.doesNotMatch(todasLasPaginas, /Medellín/);
  assert.doesNotMatch(paginas['privacidad.html'], /comprobantes/);
  assert.doesNotMatch(todasLasPaginas, /Continuar al pago/);
  for (const [f, html] of Object.entries(paginas))
    assert.match(html, /aria-label="Escríbenos por WhatsApp \(abre en otra pestaña\)"/, f);
});

test('no quedan imágenes data:image en HTML, CSS ni JS', () => {
  for (const file of statics) assert.doesNotMatch(read(file), /data:image\/[a-z]+;base64,[A-Za-z0-9+/]{40}/, file);
});

test('el logo y las fotos del catálogo existen en WebP', () => {
  assert.ok(statSync(join(root, 'assets/marca/logo.webp')).size < 100 * 1024);
  for (const id of ['mo', 'os', 'snoopy', 'space', 'eb', 'angel', 'death', 'bugatti', 'bang'])
    assert.ok(existsSync(join(root, `assets/catalogo/${id}.webp`)), id);
});

test('las fuentes no se cargan con @import', () => {
  for (const file of statics.filter((f) => f.endsWith('.css'))) assert.doesNotMatch(read(file), /@import/, file);
});

test('las páginas no traen productos escritos a mano', () => {
  assert.doesNotMatch(todasLasPaginas, /id="producto-|id="compra5-|href="#producto-/);
  assert.match(paginas['mayoristas.html'], /<template id="tpl-compra5"/);
});

test('cada página de la tienda declara el importmap de GSAP y no lo carga en el panel', () => {
  for (const [f, html] of Object.entries(paginas)) assert.match(html, /"gsap": "\/js\/vendor\/gsap\.js"/, f);
  assert.doesNotMatch(read('admin.html'), /js\/vendor/);
});

test('ensamblar reemplaza parciales y falla si falta uno', () => {
  assert.equal(ensamblar('a<!-- @parcial x -->b', { x: 'X\n' }), 'aXb');
  assert.throws(() => ensamblar('<!-- @parcial nada -->', {}, 'p.html'), /Falta el parcial "nada" usado en p\.html/);
});

for (const name of ['auth', 'orders', 'ops', 'media', 'site-config']) {
  test(`la función ${name} carga y exporta un handler`, async () => {
    const mod = await import(`../netlify/functions/${name}.mjs`);
    assert.equal(typeof mod.default, 'function');
  });
}

// El deploy publica solo dist/ con la lista explícita de archivos públicos.
test('el build publica solo archivos públicos (sin docs, tests, funciones ni .env)', async () => {
  const { mkdtempSync, writeFileSync, mkdirSync: mk } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { construir } = await import('../scripts/build.mjs');
  const raiz = mkdtempSync(join(tmpdir(), 'neblua-build-'));
  for (const f of [
    ...Object.keys(RUTAS).map((f) => 'paginas/' + f),
    'parciales/p.html',
    'admin.html',
    'CLAUDE.md',
    '.env',
    'css/a.css',
    'js/a.js',
    'js/.env',
    'assets/x.webp',
    'docs/d.md',
    'tests/t.mjs',
    'playwright-report/index.html',
    'fotos-trabajo/originales/x.jpg',
    'fotos-trabajo/sin-fondo/x.webp',
    'js/vendor/VENDOR.md',
  ].map((f) => join(raiz, f))) {
    mk(dirname(f), { recursive: true });
    writeFileSync(f, f.includes('/paginas/') ? '<!-- @parcial p -->' : 'x');
  }
  const dist = construir(raiz, join(raiz, 'dist'), {});
  const publicados = readdirSync(dist, { recursive: true })
    .filter((f) => statSync(join(dist, f)).isFile())
    .sort();
  assert.deepEqual(publicados, [
    '404.html',
    '_redirects',
    'admin.html',
    join('assets', 'x.webp'),
    join('catalogo', 'index.html'),
    join('condiciones', 'index.html'),
    join('css', 'a.css'),
    'index.html',
    join('informacion-producto', 'index.html'),
    join('js', 'a.js'),
    join('mayoristas', 'index.html'),
    join('pedido', 'index.html'),
    join('privacidad', 'index.html'),
    join('producto', 'index.html'),
  ]);
  assert.equal(readFileSync(join(dist, 'index.html'), 'utf8'), 'x');
  assert.match(readFileSync(join(dist, '_redirects'), 'utf8'), /^\/producto\/\* {2}\/producto\/index\.html {2}200$/m);
  for (const r of ['catalogo', 'mayoristas', 'pedido', 'privacidad', 'informacion-producto', 'condiciones'])
    assert.match(
      readFileSync(join(dist, '_redirects'), 'utf8'),
      new RegExp(`^/${r} {2}/${r}/index\\.html {2}200!$`, 'm'),
    );
  assert.match(read('netlify.toml'), /publish = "dist"/);
});

// Staging no debe indexarse (ADR-030): NEBLUA_NOINDEX=true genera dist/_headers; sin ella, producción no lo tiene.
test('el build agrega X-Robots-Tag solo con NEBLUA_NOINDEX=true', async () => {
  const { mkdtempSync, writeFileSync, mkdirSync: mk } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { construir } = await import('../scripts/build.mjs');
  const raiz = mkdtempSync(join(tmpdir(), 'neblua-noindex-'));
  for (const f of [
    ...Object.keys(RUTAS).map((f) => 'paginas/' + f),
    'parciales/p.html',
    'admin.html',
    'css/a.css',
    'js/a.js',
    'assets/x.webp',
  ].map((f) => join(raiz, f))) {
    mk(dirname(f), { recursive: true });
    writeFileSync(f, 'x');
  }
  const cabeceras = (env) => {
    const dist = construir(raiz, join(raiz, 'dist'), env);
    return existsSync(join(dist, '_headers')) ? readFileSync(join(dist, '_headers'), 'utf8') : null;
  };
  assert.match(cabeceras({ NEBLUA_NOINDEX: 'true' }), /^\/\*\n {2}X-Robots-Tag: noindex, nofollow\n$/);
  for (const env of [{}, { NEBLUA_NOINDEX: '1' }, { NEBLUA_NOINDEX: 'TRUE' }, { NEBLUA_NOINDEX: 'false' }])
    assert.equal(cabeceras(env), null, JSON.stringify(env));
});
