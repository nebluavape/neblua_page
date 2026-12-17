// Arma dist/ con SOLO los archivos públicos del sitio (lista explícita). Netlify publica dist/:
// docs, tests, código de las funciones, reportes de Playwright y archivos .env nunca se publican.
// Las páginas de la tienda se ensamblan desde paginas/*.html con los parciales de parciales/*.html.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, watch, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import process from 'node:process';
import console from 'node:console';
import { setTimeout, clearTimeout } from 'node:timers';

export const PUBLICOS = ['admin.html', 'css', 'js', 'assets'];
export const FUENTES = ['paginas', 'parciales'];

// Página fuente → ruta publicada.
export const RUTAS = {
  'inicio.html': 'index.html',
  'catalogo.html': 'catalogo/index.html',
  'producto.html': 'producto/index.html',
  'mayoristas.html': 'mayoristas/index.html',
  'pedido.html': 'pedido/index.html',
  'privacidad.html': 'privacidad/index.html',
  'informacion-producto.html': 'informacion-producto/index.html',
  'condiciones.html': 'condiciones/index.html',
  '404.html': '404.html',
};

// /producto/<slug> sirve siempre la misma página; el JS resuelve el producto por el slug.
// Las páginas sin barra final se sirven directo (200!): sin esto Netlify responde 301 a /catalogo/ en cada clic.
export const REDIRECCIONES =
  ['catalogo', 'mayoristas', 'pedido', 'privacidad', 'informacion-producto', 'condiciones']
    .map((r) => `/${r}  /${r}/index.html  200!\n`)
    .join('') + '/producto/*  /producto/index.html  200\n';

// Solo staging (ADR-030): con NEBLUA_NOINDEX exactamente 'true' ningún archivo del sitio se indexa.
// Producción nunca define la variable.
const SIN_INDEXAR = '/*\n  X-Robots-Tag: noindex, nofollow\n';
const MARCADOR = /<!-- @parcial ([a-z0-9-]+) -->/g;

// Reemplaza cada <!-- @parcial nombre --> por parciales/nombre.html. Un parcial que falta es un error.
export function ensamblar(html, parciales, pagina = '') {
  return html.replace(MARCADOR, (_, nombre) => {
    if (!(nombre in parciales)) throw Error(`Falta el parcial "${nombre}" usado en ${pagina}.`);
    return parciales[nombre].trimEnd();
  });
}

function leerParciales(raiz) {
  const dir = join(raiz, 'parciales'),
    parciales = {};
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.html')))
    parciales[f.slice(0, -5)] = readFileSync(join(dir, f), 'utf8');
  return parciales;
}

export function construir(raiz = process.cwd(), destino = join(raiz, 'dist'), env = process.env) {
  for (const p of [...PUBLICOS, ...FUENTES]) if (!existsSync(join(raiz, p))) throw Error(`Falta ${p} para el build.`);
  rmSync(destino, { recursive: true, force: true });
  mkdirSync(destino, { recursive: true });
  for (const p of PUBLICOS) {
    // Sin archivos ocultos (.DS_Store, .env…) ni documentación (.md) aunque estén dentro de las carpetas públicas.
    cpSync(join(raiz, p), join(destino, p), {
      recursive: true,
      filter: (origen) =>
        !origen.toLowerCase().endsWith('.md') &&
        !origen
          .slice(raiz.length)
          .split(/[\\/]/)
          .some((parte) => parte.startsWith('.')),
    });
  }
  const parciales = leerParciales(raiz);
  for (const [fuente, ruta] of Object.entries(RUTAS)) {
    const html = readFileSync(join(raiz, 'paginas', fuente), 'utf8');
    mkdirSync(dirname(join(destino, ruta)), { recursive: true });
    writeFileSync(join(destino, ruta), ensamblar(html, parciales, fuente));
  }
  writeFileSync(join(destino, '_redirects'), REDIRECCIONES);
  if (env.NEBLUA_NOINDEX === 'true') writeFileSync(join(destino, '_headers'), SIN_INDEXAR);
  return destino;
}

// Modo desarrollo: vuelve a construir cuando cambia una carpeta de la tienda (sin dependencias).
export function vigilar(raiz = process.cwd()) {
  let espera;
  const reconstruir = () => {
    clearTimeout(espera);
    espera = setTimeout(() => {
      try {
        construir(raiz, join(raiz, 'dist'), process.env);
        console.log('dist reconstruido');
      } catch (e) {
        console.error('build:', e.message);
      }
    }, 120);
  };
  for (const p of [...PUBLICOS, ...FUENTES]) watch(join(raiz, p), { recursive: !p.endsWith('.html') }, reconstruir);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  console.log('dist listo:', construir());
  if (process.argv.includes('--vigilar')) vigilar();
}
