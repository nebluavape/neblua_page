// Lógica pura de la mudanza de Blobs (scripts/blobs-comun.mjs): nombres de archivo, plan sin sobrescribir y carpeta.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ALMACENES_MUDANZA,
  PRODUCCION,
  archivoDeClave,
  carpetaFueraDelRepo,
  claveDeArchivo,
  planImportacion,
} from '../scripts/blobs-comun.mjs';

test('las claves con / se guardan como un solo archivo y vuelven igual', () => {
  for (const clave of ['pedidos/2026-11/NV-261112-ABC123', 'inventario', 'site-v23', 'a b/ñ%c'])
    assert.equal(claveDeArchivo(archivoDeClave(clave)), clave);
  assert.doesNotMatch(archivoDeClave('pedidos/2026-11/NV-1'), /\//);
});

test('el plan solo escribe las claves que el destino no tiene', () => {
  assert.deepEqual(planImportacion(['a', 'b', 'c'], ['b']), { escribir: ['a', 'c'], omitir: 1 });
  assert.deepEqual(planImportacion(['a'], ['a', 'z']), { escribir: [], omitir: 1 });
  assert.deepEqual(planImportacion([], ['a']), { escribir: [], omitir: 0 });
});

test('la exportación nunca va dentro del repositorio', () => {
  assert.equal(carpetaFueraDelRepo('/repo/exportacion', '/repo'), false);
  assert.equal(carpetaFueraDelRepo('/repo', '/repo'), false);
  assert.equal(carpetaFueraDelRepo('/tmp/exportacion', '/repo'), true);
  assert.equal(carpetaFueraDelRepo('/repo-otro/x', '/repo'), true);
});

test('viajan los almacenes del negocio, no los temporales ni los de la V25', () => {
  for (const a of ['neblua-pedidos-v31', 'neblua-site-config-v23', 'neblua-product-images-v30'])
    assert.ok(ALMACENES_MUDANZA.includes(a), a);
  for (const a of ['neblua-order-rate-v25', 'neblua-login-guard-v30', 'neblua-orders-v25'])
    assert.ok(!ALMACENES_MUDANZA.includes(a), a);
  assert.equal(PRODUCCION, 'fbc637d6-6eae-4123-9a6c-32e3ee377f9e');
});

test('enParalelo procesa todo sin pasar el límite', async () => {
  const { enParalelo } = await import('../scripts/blobs-comun.mjs');
  let activos = 0,
    maximo = 0;
  const hechos = [];
  await enParalelo(
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    async (n) => {
      activos++;
      maximo = Math.max(maximo, activos);
      await new Promise((r) => setTimeout(r, 5));
      hechos.push(n);
      activos--;
    },
    3,
  );
  assert.equal(hechos.length, 10);
  assert.ok(maximo <= 3);
  await enParalelo([], async () => assert.fail('no debe correr'));
});
