// Común a scripts/exportar-blobs.mjs e importar-blobs.mjs (mudanza al Netlify del cliente, docs/MUDANZA.md).
// Todo pasa por la CLI de Netlify con la sesión ya iniciada (`npx netlify login`): los scripts nunca leen ni
// imprimen el token. El sitio se elige con NETLIFY_SITE_ID, que es como lo leen los comandos `blobs:*`.
import { execFile } from 'node:child_process';
import { isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import process from 'node:process';

export const RAIZ = fileURLToPath(new URL('..', import.meta.url));
// Producción provisional (ADR-038): se puede exportar desde aquí, nunca importar aquí.
export const PRODUCCION = 'fbc637d6-6eae-4123-9a6c-32e3ee377f9e';

// Datos del negocio que viajan con la tienda: lógica v31, catálogo y precios, gastos y fotos subidas desde el panel.
// No viajan los almacenes temporales (límite de pedidos, intentos de login) ni los de la V25 (ADR-038).
export const ALMACENES_MUDANZA = Object.freeze([
  'neblua-pedidos-v31',
  'neblua-inventario-v31',
  'neblua-ajustes-v31',
  'neblua-auditoria-v31',
  'neblua-site-config-v23',
  'neblua-finance-v30',
  'neblua-product-images-v30',
]);

/** Nombre de archivo reversible para una clave (las claves llevan '/', p. ej. pedidos/2026-11/NV-…). */
export const archivoDeClave = (clave) => encodeURIComponent(clave) + '.blob';
export const claveDeArchivo = (archivo) => decodeURIComponent(archivo.replace(/\.blob$/, ''));

/** Qué escribir en el destino: solo las claves que aún no existen (nunca se sobrescribe). */
export function planImportacion(origen, destino) {
  const existentes = new Set(destino);
  const escribir = origen.filter((k) => !existentes.has(k));
  return { escribir, omitir: origen.length - escribir.length };
}

/** La carpeta de exportación lleva datos personales de pedidos: nunca dentro del repositorio. */
export function carpetaFueraDelRepo(carpeta, raiz = RAIZ) {
  const rel = relative(resolve(raiz), resolve(carpeta));
  return rel.startsWith('..') || isAbsolute(rel);
}

export function argumentos(argv = process.argv.slice(2)) {
  const valor = (n) => {
    const i = argv.indexOf(n);
    return i >= 0 ? argv[i + 1] || '' : '';
  };
  return { sitio: valor('--site'), carpeta: valor('--dir'), ejecutar: argv.includes('--ejecutar') };
}

export function netlify(args, sitio) {
  return new Promise((ok, mal) => {
    execFile(
      'npx',
      ['--no-install', 'netlify', ...args],
      { cwd: RAIZ, env: { ...process.env, NETLIFY_SITE_ID: sitio }, maxBuffer: 64 * 1024 * 1024 },
      (error, stdout) =>
        error ? mal(new Error(`netlify ${args[0]} falló (${error.code ?? 'sin código'})`)) : ok(stdout),
    );
  });
}

/** Corre `tarea` sobre cada elemento con `limite` a la vez (cada llamada a la CLI tarda ~2 s). */
export async function enParalelo(elementos, tarea, limite = 6) {
  const cola = [...elementos];
  const obreros = Array.from({ length: Math.min(limite, cola.length) }, async () => {
    while (cola.length) await tarea(cola.shift());
  });
  await Promise.all(obreros);
}

export async function nombreSitio(sitio) {
  const salida = await netlify(['api', 'getSite', '--data', JSON.stringify({ site_id: sitio })], sitio);
  return JSON.parse(salida).name;
}

export async function listarClaves(almacen, sitio) {
  const d = JSON.parse((await netlify(['blobs:list', almacen, '--json'], sitio)) || '[]');
  return (Array.isArray(d) ? d : d.blobs || []).map((b) => b.key).sort();
}
