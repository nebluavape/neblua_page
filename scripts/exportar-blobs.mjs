// Exporta los almacenes del negocio de un sitio Netlify a una carpeta local (mudanza, docs/MUDANZA.md).
// Uso: node scripts/exportar-blobs.mjs --site <SITE_ID> --dir <carpeta fuera del repo> [--ejecutar]
// Sin --ejecutar es una prueba: solo cuenta las claves. Con --ejecutar escribe <carpeta>/<almacén>/<clave>.blob y
// manifiesto.json, y vuelve a contar los archivos. No modifica el sitio de origen. La carpeta debe estar vacía.
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import console from 'node:console';
import process from 'node:process';
import {
  ALMACENES_MUDANZA,
  archivoDeClave,
  argumentos,
  carpetaFueraDelRepo,
  enParalelo,
  listarClaves,
  netlify,
  nombreSitio,
} from './blobs-comun.mjs';

function fallar(mensaje) {
  console.error('Exportar: ' + mensaje);
  process.exit(1);
}

const { sitio, carpeta, ejecutar } = argumentos();
if (!sitio || !carpeta) fallar('uso: node scripts/exportar-blobs.mjs --site <SITE_ID> --dir <carpeta> [--ejecutar]');
if (!carpetaFueraDelRepo(carpeta)) fallar('la carpeta debe estar fuera del repositorio (lleva datos personales).');
if (ejecutar && existsSync(carpeta) && readdirSync(carpeta).length) fallar('la carpeta no está vacía.');

const nombre = await nombreSitio(sitio).catch(() => fallar('el sitio no existe o no hay sesión de Netlify.'));
console.log(`Origen: ${nombre} (${sitio}) · ${ejecutar ? 'EXPORTANDO' : 'prueba (sin escribir nada)'}`);

const manifiesto = { sitio, nombre, fecha: new Date().toISOString(), almacenes: {} };
for (const almacen of ALMACENES_MUDANZA) {
  const claves = await listarClaves(almacen, sitio);
  manifiesto.almacenes[almacen] = claves;
  if (!ejecutar) {
    console.log(`  ${almacen.padEnd(28)} ${claves.length} claves`);
    continue;
  }
  const dir = join(carpeta, almacen);
  mkdirSync(dir, { recursive: true });
  await enParalelo(claves, (clave) =>
    netlify(['blobs:get', almacen, clave, '--output', join(dir, archivoDeClave(clave))], sitio),
  );
  const archivos = readdirSync(dir).length;
  console.log(
    `  ${almacen.padEnd(28)} ${claves.length} claves → ${archivos} archivos ${archivos === claves.length ? '✓' : '✗'}`,
  );
  if (archivos !== claves.length) fallar(`faltan archivos en ${almacen}; repite la exportación en una carpeta nueva.`);
}
if (ejecutar) {
  writeFileSync(join(carpeta, 'manifiesto.json'), JSON.stringify(manifiesto, null, 2));
  console.log(`Listo: ${carpeta}. Guárdala cifrada o bórrala tras importar: tiene datos personales de los pedidos.`);
} else {
  console.log('Prueba terminada. Para exportar, agrega --ejecutar.');
}
