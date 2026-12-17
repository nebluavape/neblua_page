// Mapa visual de productos (Fase 2, TASK-003): fotos recortadas y glow de DESIGN.md §2.2.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { visualProducto } from '../js/tienda/productos-visual.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

// Tabla de DESIGN.md §2.2 (fuente de verdad), leída del propio documento.
const tabla = readFileSync(join(root, 'DESIGN.md'), 'utf8')
  .split('\n')
  .map((l) => /^\|\s*`(\w+)`\s*\|\s*`([^`]+\.webp)`\s*\|\s*`(#[0-9a-f]{6})`/i.exec(l))
  .filter(Boolean)
  .map(([, id, foto, glow]) => ({ id, foto, glow }));

test('se leyeron los 9 productos de DESIGN.md §2.2', () => {
  assert.deepEqual(
    tabla.map((f) => f.id),
    ['mo', 'os', 'snoopy', 'space', 'eb', 'angel', 'death', 'bugatti', 'bang'],
  );
});

for (const { id, foto, glow } of tabla) {
  test(`${id}: foto recortada y glow de §2.2`, () => {
    const v = visualProducto({ id, photo: 'assets/catalogo/x.webp', accent: '#000000' });
    assert.equal(v.foto, `/assets/productos/${foto}`);
    assert.equal(v.glow.toLowerCase(), glow.toLowerCase());
    assert.ok(existsSync(join(root, v.foto.slice(1))), `no existe ${v.foto}`);
  });
}

test('un id desconocido usa photo y accent del catálogo', () => {
  assert.deepEqual(visualProducto({ id: 'nuevo', photo: 'assets/catalogo/nuevo.webp', accent: '#123456' }), {
    foto: 'assets/catalogo/nuevo.webp',
    glow: '#123456',
  });
  assert.deepEqual(visualProducto({ id: 'toString', photo: 'a.webp', accent: '#abcdef' }), {
    foto: 'a.webp',
    glow: '#abcdef',
  });
  assert.deepEqual(visualProducto(undefined), { foto: '', glow: '' });
});
