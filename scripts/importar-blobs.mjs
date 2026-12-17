// Importa una exportación de scripts/exportar-blobs.mjs en otro sitio Netlify (mudanza, docs/MUDANZA.md).
// Uso: node scripts/importar-blobs.mjs --site <SITE_ID destino> --dir <carpeta exportada> [--ejecutar]
// Sin --ejecutar es una prueba: cuenta lo que haría. Nunca sobrescribe: solo escribe las claves que el destino no
// tiene. Cuenta las claves antes y después. Se niega a importar en la producción provisional (ADR-038).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import console from 'node:console';
import process from 'node:process';
import {
  ALMACENES_MUDANZA,
  PRODUCCION,
  archivoDeClave,
  argumentos,
  enParalelo,
  listarClaves,
  netlify,
  nombreSitio,
  planImportacion,
} from './blobs-comun.mjs';

function fallar(mensaje) {
  console.error('Importar: ' + mensaje);
  process.exit(1);
}

const { sitio, carpeta, ejecutar } = argumentos();
if (!sitio || !carpeta) fallar('uso: node scripts/importar-blobs.mjs --site <SITE_ID> --dir <carpeta> [--ejecutar]');
if (sitio === PRODUCCION) fallar('no se importa en aesthetic-muffin (producción provisional): es el origen.');
const rutaManifiesto = join(carpeta, 'manifiesto.json');
if (!existsSync(rutaManifiesto)) fallar('la carpeta no tiene manifiesto.json (¿es una exportación?).');
const manifiesto = JSON.parse(readFileSync(rutaManifiesto, 'utf8'));
if (manifiesto.sitio === sitio) fallar('el destino es el mismo sitio de origen.');

// Todos los archivos del manifiesto deben estar antes de empezar.
for (const [almacen, claves] of Object.entries(manifiesto.almacenes)) {
  if (!ALMACENES_MUDANZA.includes(almacen)) fallar(`almacén inesperado en el manifiesto: ${almacen}`);
  for (const clave of claves)
    if (!existsSync(join(carpeta, almacen, archivoDeClave(clave)))) fallar(`falta el archivo de ${almacen}/${clave}`);
}

const nombre = await nombreSitio(sitio).catch(() => fallar('el sitio no existe o no hay sesión de Netlify.'));
console.log(`Origen: ${manifiesto.nombre} (exportado ${manifiesto.fecha}) → destino: ${nombre} (${sitio})`);
console.log(ejecutar ? 'IMPORTANDO (sin sobrescribir)' : 'Prueba (sin escribir nada)');

const planes = [];
for (const [almacen, claves] of Object.entries(manifiesto.almacenes)) {
  const antes = await listarClaves(almacen, sitio);
  const plan = planImportacion(claves, antes);
  planes.push({ almacen, antes: antes.length, ...plan });
  console.log(
    `  ${almacen.padEnd(28)} origen ${claves.length} · destino antes ${antes.length} · a escribir ${plan.escribir.length} · ya existen ${plan.omitir}`,
  );
}
if (!ejecutar) {
  console.log('Prueba terminada. Para importar, agrega --ejecutar.');
  process.exit(0);
}

const rl = createInterface({ input: process.stdin, output: process.stdout });
const confirma = await rl.question(`Escribe el nombre del sitio destino (${nombre}) para confirmar: `);
rl.close();
if (confirma.trim() !== nombre) fallar('el nombre no coincide; no se escribió nada.');

let errores = 0;
for (const { almacen, antes, escribir } of planes) {
  await enParalelo(escribir, (clave) =>
    netlify(['blobs:set', almacen, clave, '--input', join(carpeta, almacen, archivoDeClave(clave)), '--force'], sitio),
  );
  const despues = (await listarClaves(almacen, sitio)).length;
  const bien = despues === antes + escribir.length;
  if (!bien) errores++;
  console.log(`  ${almacen.padEnd(28)} antes ${antes} + ${escribir.length} = después ${despues} ${bien ? '✓' : '✗'}`);
}
if (errores) fallar(`${errores} almacenes no cuadran; revisa antes de abrir la tienda nueva.`);
console.log('Importación completa.');
