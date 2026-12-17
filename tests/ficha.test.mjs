// Ficha técnica (S1): normalización de la tienda, limpieza del servidor y conteo del panel.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCatalog, catalog, normalizarFicha } from '../js/tienda/catalogo.js';
import { limpiarFicha } from '../netlify/functions/lib/catalogo.mjs';
import { fichaDesdeFormulario, productoDesdeFormulario, productosSinFichaCompleta } from '../js/admin/logica.js';
import { avisoFichaTecnica } from '../js/admin/configuracion.js';

const base = { id: 'x1', brand: 'MARCA', model: 'Modelo', price: 50000, flavors: ['Uva'], status: 'publicado' };
const completa = {
  bateria: '550 mAh',
  potencia: '10 W',
  vidaUtil: '5000 puffs',
  recargable: 'Sí',
  accesorios: 'Ninguno',
};

test('normalize: producto con ficha conserva solo campos llenos', () => {
  loadCatalog({ catalog: [{ ...base, ficha: { bateria: ' 550 mAh ', potencia: '' } }] });
  assert.deepEqual(catalog[0].ficha, { bateria: '550 mAh' });
});

test('normalize: sin ficha o ficha vacía da null', () => {
  loadCatalog({ catalog: [base, { ...base, id: 'x2', ficha: {} }] });
  assert.equal(catalog[0].ficha, null);
  assert.equal(catalog[1].ficha, null);
});

test('ficha: recorta a 200, descarta claves desconocidas e ignora valores no string', () => {
  for (const f of [normalizarFicha, limpiarFicha]) {
    const r = f({ bateria: 'a'.repeat(300), extra: 'x', potencia: 5, vidaUtil: null, accesorios: ['a'] });
    assert.deepEqual(r, { bateria: 'a'.repeat(200) });
    assert.equal(f('texto'), null);
    assert.equal(f([]), null);
    assert.equal(f(undefined), null);
  }
});

test('ficha: el HTML se conserva como texto (la tienda lo pinta con textContent)', () => {
  assert.equal(normalizarFicha({ bateria: '<img onerror=x>' }).bateria, '<img onerror=x>');
});

test('panel: fichaDesdeFormulario y productoDesdeFormulario', () => {
  assert.equal(fichaDesdeFormulario({}), null);
  assert.deepEqual(fichaDesdeFormulario({ ficha_bateria: ' 500 mAh ', ficha_potencia: '  ' }), { bateria: '500 mAh' });
  const v = { ...base, price: '50000', flavors: 'Uva', ficha_potencia: '10 W' };
  assert.deepEqual(productoDesdeFormulario(v, {}).ficha, { potencia: '10 W' });
  // Vaciar los campos quita la ficha anterior.
  assert.equal('ficha' in productoDesdeFormulario({ ...v, ficha_potencia: '' }, { ficha: { potencia: 'x' } }), false);
});

test('panel: conteo de publicados sin ficha completa en ambos catálogos', () => {
  const datos = {
    catalog: [
      { ...base, ficha: completa },
      { ...base, id: 'a', ficha: { bateria: 'x' } },
      { ...base, id: 'b' },
      { ...base, id: 'c', status: 'oculto' },
    ],
    cards: [
      { ...base, id: 'd', status: 'agotado' },
      { ...base, id: 'e' },
    ],
  };
  assert.equal(productosSinFichaCompleta(datos), 3);
  assert.equal(productosSinFichaCompleta({}), 0);
  assert.equal(avisoFichaTecnica(0), '');
  assert.equal(avisoFichaTecnica(1), '1 producto publicado sin ficha técnica completa');
  assert.equal(avisoFichaTecnica(3), '3 productos publicados sin ficha técnica completa');
});
