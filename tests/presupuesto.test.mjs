// Presupuesto de JS inicial por página de la tienda (DESIGN.md §6.6): ≤ 60 KB gzip, GSAP incluido.
// "Inicial" = scripts de la página y su grafo de import estáticos, más los .min.js que cargan los puentes de
// GSAP. Los import() dinámicos (Flip, ScrollTrigger diferidos) no cuentan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, posix } from 'node:path';
import { gzipSync } from 'node:zlib';
import { RUTAS, ensamblar } from '../scripts/build.mjs';

export const PRESUPUESTO = 60_000;
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(join(root, f), 'utf8');
const parciales = Object.fromEntries(
  readdirSync(join(root, 'parciales')).map((f) => [f.replace(/\.html$/, ''), read('parciales/' + f)]),
);

// Rutas absolutas del sitio (/js/a.js) → ruta del repo (js/a.js).
const repo = (url) => url.replace(/^\//, '');

function importmapDe(html) {
  const m = /<script type="importmap">([\s\S]*?)<\/script>/.exec(html);
  return m ? JSON.parse(m[1]).imports : {};
}

// Grafo de módulos estático desde una URL del sitio. Devuelve el conjunto de archivos del repo.
export function grafo(entradas, importmap) {
  const vistos = new Set(),
    pendientes = [...entradas];
  while (pendientes.length) {
    const url = pendientes.pop(),
      archivo = repo(url);
    if (vistos.has(archivo)) continue;
    assert.ok(existsSync(join(root, archivo)), `no existe ${archivo}`);
    vistos.add(archivo);
    if (!archivo.endsWith('.js') || archivo.endsWith('.min.js')) continue;
    const codigo = read(archivo);
    // import x from '...'; import '...'; export ... from '...' (no import('...'))
    for (const m of codigo.matchAll(
      /(?:^|[;\n])\s*(?:import|export)\s[^'"`]*?from\s*['"]([^'"]+)['"]|(?:^|[;\n])\s*import\s*['"]([^'"]+)['"]/g,
    )) {
      const espec = m[1] || m[2];
      const destino = importmap[espec] || (espec.startsWith('.') ? posix.join(posix.dirname(url), espec) : espec);
      pendientes.push(destino);
    }
    // Un import() de nivel superior (`const x = import('…')` sin sangría) se descarga al evaluar el módulo, antes de
    // `load`: cuenta como inicial (p. ej. gsap en js/motion.js). Los import() dentro de funciones (plugins, carga en
    // reposo) no cuentan.
    for (const m of codigo.matchAll(
      /^(?:export\s+)?(?:const|let|var)\s+\w+\s*=\s*import\(\s*['"]([^'"]+)['"]\s*\)/gm,
    )) {
      const espec = m[1];
      pendientes.push(importmap[espec] || (espec.startsWith('.') ? posix.join(posix.dirname(url), espec) : espec));
    }
    // Puentes de GSAP: cargan el UMD oficial con cargarScript(new URL('./…min.js', import.meta.url)).
    for (const m of codigo.matchAll(/cargarScript\(new URL\('([^']+\.min\.js)'/g))
      pendientes.push(posix.join(posix.dirname(url), m[1]));
  }
  return vistos;
}

export function jsInicial(html) {
  const importmap = importmapDe(html);
  const entradas = [...html.matchAll(/<script(?![^>]*type="importmap")[^>]*\ssrc="([^"]+)"/g)].map((m) => m[1]);
  const archivos = grafo(entradas, importmap);
  let bytes = 0;
  for (const f of archivos) bytes += gzipSync(readFileSync(join(root, f)), { level: 9 }).length;
  return { bytes, archivos: [...archivos].sort() };
}

// Excepciones por página (DESIGN.md §6.6): solo el inicio puede llegar a 65 KB, y solo si no cabe en 60 tras recortar
// el JS viejo. El hero se ve completo sin JS y su foto (LCP) no depende de GSAP.
export const EXCEPCIONES = { 'inicio.html': 65_000 };
// Páginas que pueden cargar js/motion.js (y con él GSAP) antes de `load`; las demás lo piden con import() diferido.
const MOTION_INICIAL = new Set(['inicio.html']);

for (const pagina of Object.keys(RUTAS)) {
  const limite = EXCEPCIONES[pagina] ?? PRESUPUESTO;
  test(`${pagina}: JS inicial ≤ ${limite} bytes gzip`, () => {
    const { bytes, archivos } = jsInicial(ensamblar(read('paginas/' + pagina), parciales, pagina));
    assert.ok(archivos.length > 0, 'la página no carga JS');
    assert.ok(bytes <= limite, `${pagina}: ${bytes} bytes gzip > ${limite}\n${archivos.join('\n')}`);
    if (!MOTION_INICIAL.has(pagina))
      assert.ok(
        !archivos.includes('js/motion.js'),
        `${pagina} carga js/motion.js de forma estática (debe ser diferido)`,
      );
  });
}

test('solo el inicio puede tener excepción, y como máximo 65 KB', () => {
  for (const [pagina, limite] of Object.entries(EXCEPCIONES)) {
    assert.equal(pagina, 'inicio.html');
    assert.ok(limite <= 65_000);
  }
});

test('el grafo sigue los puentes de GSAP hasta el archivo oficial', () => {
  const archivos = grafo(['/js/vendor/gsap-split-text.js'], {});
  assert.ok(archivos.has('js/vendor/gsap-3.15.0/gsap.min.js'));
  assert.ok(archivos.has('js/vendor/gsap-3.15.0/SplitText.min.js'));
  assert.ok(!archivos.has('js/vendor/gsap-3.15.0/Flip.min.js'));
});

test('un import() de nivel superior cuenta como inicial; los de dentro de funciones no', () => {
  const importmap = importmapDe(parciales.cabeza);
  const archivos = grafo(['/js/motion.js'], importmap);
  assert.ok(archivos.has('js/vendor/gsap-3.15.0/gsap.min.js'));
  assert.ok(!archivos.has('js/vendor/gsap-3.15.0/Flip.min.js'));
  assert.ok(!archivos.has('js/vendor/gsap-3.15.0/ScrollTrigger.min.js'));
});
