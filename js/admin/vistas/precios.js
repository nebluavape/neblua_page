// Precios (principal): edición rápida por catálogo con action 'price' (auditada en el servidor).
import { get, post } from '../api.js';
import { aviso, conBoton, h, poner } from '../dom.js';
import { nombreLinea } from '../logica.js';

const CATALOGOS = {
  normal: { clave: 'catalog', nombre: 'Catálogo normal' },
  bulk: { clave: 'cards', nombre: 'Compra 5+' },
};
let actual = 'normal';

export async function render(c) {
  const datos = await get('catalog');
  pintar(c, datos);
}

function pintar(c, datos) {
  const lista = [...(datos[CATALOGOS[actual].clave] || [])].sort(
    (a, b) => (Number(a.order) || 0) - (Number(b.order) || 0),
  );
  poner(
    c,
    h('h2', {}, 'Precios'),
    h(
      'p',
      { class: 'muted' },
      'Cada catálogo tiene su propio precio. El cambio se aplica solo al producto y catálogo de la fila.',
    ),
    h(
      'div',
      { class: 'segmentos', role: 'group', 'aria-label': 'Catálogo' },
      Object.entries(CATALOGOS).map(([k, v]) =>
        h(
          'button',
          {
            type: 'button',
            class: k === actual ? 'ghost active' : 'ghost',
            'aria-pressed': String(k === actual),
            onclick: () => ((actual = k), pintar(c, datos)),
          },
          v.nombre,
        ),
      ),
    ),
    h(
      'div',
      { class: 'preciolist' },
      lista.map((p) => fila(p)),
    ),
  );
}

function fila(p) {
  const catalogo = actual;
  const precio = h('input', {
    type: 'number',
    min: 1,
    step: 1,
    inputmode: 'numeric',
    value: p.price ?? '',
    'aria-label': 'Precio de ' + nombreLinea(p.brand, p.model),
  });
  const costo = h('input', {
    type: 'number',
    min: 0,
    step: 1,
    inputmode: 'numeric',
    value: p.cost ?? 0,
    'aria-label': 'Costo de ' + nombreLinea(p.brand, p.model),
  });
  const guardar = h('button', { class: 'ghost', type: 'button' }, 'Guardar');
  guardar.addEventListener('click', () =>
    conBoton(guardar, async () => {
      const n = Number(precio.value),
        k = Number(costo.value || 0);
      if (!Number.isSafeInteger(n) || n < 1) throw Error('Precio inválido.');
      if (!Number.isSafeInteger(k) || k < 0) throw Error('Costo inválido.');
      const d = await post('price', { catalogo, id: p.id, precio: n, costo: k });
      p.price = d.producto?.price ?? n;
      p.cost = d.producto?.cost ?? k;
      aviso(`Precio guardado: ${nombreLinea(p.brand, p.model)}.`);
    }),
  );
  return h(
    'div',
    { class: 'preciorow' },
    h(
      'strong',
      {},
      nombreLinea(p.brand, p.model),
      p.status && p.status !== 'publicado' ? h('small', {}, ' · ' + p.status) : null,
    ),
    h('label', { class: 'field' }, 'Precio COP', precio),
    h('label', { class: 'field' }, 'Costo COP', costo),
    guardar,
  );
}
