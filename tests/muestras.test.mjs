// Páginas de muestra (Fase 2, TASK-003): paginas/_*.html solo se publican en desarrollo, en dist/_muestras/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { construir, CARPETA_MUESTRAS } from '../scripts/build.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function enTemporal(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'neblua-muestras-'));
  try {
    return fn(join(dir, 'dist'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('por defecto (producción) no se publica _muestras/', () => {
  enTemporal((destino) => {
    construir(root, destino, {});
    assert.equal(existsSync(join(destino, CARPETA_MUESTRAS)), false);
    assert.equal(existsSync(join(destino, '_componentes.html')), false);
  });
});

test('muestras: false no publica _muestras/', () => {
  enTemporal((destino) => {
    construir(root, destino, {}, { muestras: false });
    assert.equal(existsSync(join(destino, CARPETA_MUESTRAS)), false);
  });
});

test('muestras: true publica _muestras/_componentes.html ensamblada', () => {
  enTemporal((destino) => {
    construir(root, destino, {}, { muestras: true });
    const pagina = join(destino, CARPETA_MUESTRAS, '_componentes.html');
    assert.ok(existsSync(pagina), 'falta _muestras/_componentes.html');
    const html = readFileSync(pagina, 'utf8');
    assert.doesNotMatch(html, /<!-- @parcial /, 'quedó un marcador de parcial sin ensamblar');
    assert.match(html, /href="\/css\/componentes\.css"/);
    assert.doesNotMatch(html, /href="[^"]*tienda\.css"/, 'la muestra no carga tienda.css');
    // Las páginas reales se siguen publicando igual
    assert.ok(existsSync(join(destino, 'index.html')));
  });
});
