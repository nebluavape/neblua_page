// Tests de la capa de movimiento (Fase 2, TASK-003): valores de DESIGN.md §6.2/§6.3, API de §6.8, GSAP solo en
// js/motion.js y ninguna propiedad prohibida dentro de los objetos de tween.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative, sep } from 'node:path';
import { CURVA, DURACION } from '../js/motion-valores.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFileSync(join(root, file), 'utf8');
const motion = read('js/motion.js');
const sinComentarios = (js) => js.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

test('CURVA tiene exactamente los valores de DESIGN.md §6.3', () => {
  assert.deepEqual(
    { ...CURVA },
    {
      salida: 'expo.out',
      suave: 'power3.out',
      sale: 'power2.in',
      cambio: 'power2.inOut',
      vaiven: 'sine.inOut',
      rebote: 'back.out(2)',
    },
  );
  assert.ok(Object.isFrozen(CURVA));
});

test('DURACION tiene exactamente los valores de DESIGN.md §6.2', () => {
  assert.deepEqual(
    { ...DURACION },
    { presion: 0.12, rapida: 0.18, base: 0.32, panel: 0.42, media: 0.5, vuelo: 0.7, entrada: 0.9, larga: 1.1 },
  );
  assert.ok(Object.isFrozen(DURACION));
});

test('js/motion.js exporta la API de DESIGN.md §6.8', () => {
  assert.match(motion, /export\s*\{\s*CURVA,\s*DURACION\s*\}/, 'reexporta CURVA y DURACION');
  const funciones = [
    'reducido',
    'entradaHero',
    'neblina',
    'volarAlCarrito',
    'reordenarConFlip',
    'abrirPanel',
    'cerrarPanel',
    'toast',
    'abrirModal',
    'cerrarModal',
    'progreso',
    'cruzar',
    'cambioHero',
    'momentoScroll',
  ];
  for (const f of funciones)
    assert.match(motion, new RegExp(`export\\s+(?:async\\s+)?function\\s+${f}\\s*\\(`), `falta export ${f}`);
  // Solo esas funciones (y ninguna exportación suelta más)
  const exportadas = [...motion.matchAll(/export\s+(?:async\s+)?function\s+(\w+)/g)].map((m) => m[1]);
  assert.deepEqual(exportadas.sort(), [...funciones].sort());
  assert.doesNotMatch(motion, /export\s+(?:const|let|var|default)\b/);
});

// gsap con import() protegido: si /js/vendor/ falla, motion.js se evalúa igual y los helpers usan el respaldo CSS.
test('js/motion.js carga gsap con import() tolerante a fallos y los plugins con import() diferido', () => {
  assert.doesNotMatch(motion, /^import[^(]*'gsap'/m, 'gsap no debe ser estático');
  assert.match(motion, /const promesaGsap = import\('gsap'\)\.then\([\s\S]{0,120}?\(\) => null,?\s*\)/);
  for (const plugin of ['SplitText', 'Flip', 'ScrollTrigger']) {
    assert.doesNotMatch(motion, new RegExp(`^import[^(]*'gsap/${plugin}'`, 'm'), `${plugin} no debe ser estático`);
    assert.match(motion, new RegExp(`import\\('gsap/${plugin}'\\)`), `${plugin} con import()`);
  }
});

function archivosJs(dir) {
  return readdirSync(join(root, dir)).flatMap((f) => {
    const ruta = join(dir, f);
    if (statSync(join(root, ruta)).isDirectory()) return archivosJs(ruta);
    return /\.m?js$/.test(f) ? [ruta] : [];
  });
}

test('ningún archivo de js/ fuera de js/motion.js y js/vendor/ importa gsap', () => {
  const importaGsap = /(?:\bfrom\s*|\bimport\s*\(?\s*)['"](?:gsap(?:\/[^'"]*)?|[^'"]*vendor\/gsap[^'"]*)['"]/;
  const culpables = archivosJs('js')
    .map((f) => relative(root, join(root, f)).split(sep).join('/'))
    .filter((f) => f !== 'js/motion.js' && !f.startsWith('js/vendor/'))
    .filter((f) => importaGsap.test(read(f)));
  assert.deepEqual(culpables, []);
});

// Devuelve el texto de los argumentos de cada llamada `.nombre(` (paréntesis balanceados).
function argumentosDe(codigo, nombres) {
  const salida = [];
  const re = new RegExp(`\\.(?:${nombres.join('|')})\\(`, 'g');
  for (const m of codigo.matchAll(re)) {
    let nivel = 1,
      i = m.index + m[0].length;
    const inicio = i;
    while (i < codigo.length && nivel > 0) {
      if (codigo[i] === '(') nivel++;
      else if (codigo[i] === ')') nivel--;
      i++;
    }
    salida.push({ llamada: m[0], args: codigo.slice(inicio, i - 1) });
  }
  return salida;
}

test('js/motion.js no anima propiedades prohibidas (solo transform y opacidad)', () => {
  const llamadas = argumentosDe(sinComentarios(motion), ['to', 'from', 'fromTo', 'set', 'fit', 'timeline']);
  assert.ok(llamadas.length > 15, 'no se encontraron llamadas de tween');
  const prohibidas =
    /(?:^|[\s{,])['"]?(width|height|top|left|right|bottom|margin\w*|padding\w*|backgroundColor|background|color|borderColor|filter|boxShadow|clipPath)['"]?\s*:/;
  for (const { llamada, args } of llamadas) {
    const m = prohibidas.exec(args);
    assert.equal(m, null, `${llamada} anima "${m?.[1]}": ${args.slice(0, 80)}`);
  }
});

test('js/motion.js no usa alert, confirm, prompt ni innerHTML', () => {
  const codigo = sinComentarios(motion);
  assert.doesNotMatch(codigo, /\b(alert|confirm|prompt)\s*\(/);
  assert.doesNotMatch(codigo, /innerHTML/);
});

test('volarAlCarrito no usa Flip (Flip.fit escribe top/left/margin en línea)', () => {
  const codigo = sinComentarios(motion);
  const inicio = codigo.indexOf('export async function volarAlCarrito');
  assert.ok(inicio >= 0, 'no se encontró volarAlCarrito');
  // Cuerpo de la función: desde su llave de apertura hasta la llave que la cierra.
  let i = codigo.indexOf('{', codigo.indexOf(')', inicio)),
    nivel = 0;
  const desde = i;
  do {
    if (codigo[i] === '{') nivel++;
    else if (codigo[i] === '}') nivel--;
    i++;
  } while (nivel > 0 && i < codigo.length);
  const cuerpo = codigo.slice(desde, i);
  assert.ok(cuerpo.length > 200, 'cuerpo de volarAlCarrito demasiado corto');
  assert.doesNotMatch(cuerpo, /\bFlip\b|cargarFlip/);
});
