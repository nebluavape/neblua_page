// Productos (principal): catálogo normal y Compra 5+ por separado; nunca se mezclan precios.
import { get, post } from '../api.js';
import { $, aviso, campo, conBoton, dinero, h, poner } from '../dom.js';
import { comprimirFoto } from '../imagen.js';
import { CAMPOS_FICHA, ESTADOS_PRODUCTO, moverProducto, nombreLinea, productoDesdeFormulario } from '../logica.js';
import { puffsTexto } from '../../comun/formato.js';

// clave del GET (catalog/cards) → modo de catalogSave (catalog/bulk).
const CATALOGOS = {
  catalog: { modo: 'catalog', nombre: 'Catálogo normal' },
  cards: { modo: 'bulk', nombre: 'Compra 5+' },
};
let actual = 'catalog';

export async function render(c, ctx) {
  const datos = await get('catalog');
  pintar(c, ctx, datos);
}

const ordenados = (lista) => [...(lista || [])].sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));

async function guardar(datos, clave, lista, ctx, mensaje) {
  const d = await post('catalogSave', { mode: CATALOGOS[clave].modo, products: lista });
  aviso(mensaje || `${CATALOGOS[clave].nombre} guardado: ${d.saved} productos.`);
  await ctx.recargar();
}

function pintar(c, ctx, datos) {
  const lista = ordenados(datos[actual]);
  const selector = h(
    'div',
    { class: 'segmentos', role: 'group', 'aria-label': 'Catálogo' },
    Object.entries(CATALOGOS).map(([k, v]) =>
      h(
        'button',
        {
          type: 'button',
          class: k === actual ? 'ghost active' : 'ghost',
          'aria-pressed': String(k === actual),
          onclick: () => {
            actual = k;
            poner(c);
            pintar(c, ctx, datos);
          },
        },
        v.nombre,
      ),
    ),
  );
  const cambiar = (boton, p, cambios, mensaje) =>
    conBoton(boton, () =>
      guardar(
        datos,
        actual,
        lista.map((x) => (x.id === p.id ? { ...x, ...cambios } : x)),
        ctx,
        mensaje,
      ),
    );
  poner(
    c,
    h('h2', {}, 'Productos'),
    h(
      'p',
      { class: 'muted' },
      'Cada catálogo tiene sus propios precios. Los cambios se publican al guardar; archivar conserva el historial.',
    ),
    h(
      'div',
      { class: 'toolbar' },
      selector,
      h(
        'button',
        { class: 'primary', type: 'button', onclick: () => abrirEditor(null, datos, actual, ctx) },
        '+ Nuevo producto',
      ),
    ),
    h(
      'div',
      { class: 'cardlist' },
      lista.map((p, i) =>
        h(
          'div',
          { class: 'product' },
          h('img', { src: p.photo || '', alt: '', loading: 'lazy' }),
          h(
            'div',
            { class: 'meta' },
            h('strong', {}, nombreLinea(p.brand, p.model)),
            h(
              'small',
              {},
              `${dinero(p.price)} · ${(p.flavors || []).length} sabores · ${ESTADOS_PRODUCTO[p.status] || p.status || 'Publicado'}`,
            ),
            h('small', {}, `Orden ${p.order || 0}${p.puffs ? ' · ' + puffsTexto(p.puffs) : ''}`),
            h(
              'div',
              { class: 'actions' },
              h(
                'button',
                { class: 'ghost', type: 'button', onclick: () => abrirEditor(p, datos, actual, ctx) },
                'Editar',
              ),
              p.status === 'oculto'
                ? h(
                    'button',
                    {
                      class: 'ghost',
                      type: 'button',
                      onclick: (e) => cambiar(e.currentTarget, p, { status: 'publicado' }, 'Producto publicado.'),
                    },
                    'Publicar',
                  )
                : h(
                    'button',
                    {
                      class: 'ghost',
                      type: 'button',
                      onclick: (e) => cambiar(e.currentTarget, p, { status: 'oculto' }, 'Producto oculto.'),
                    },
                    'Ocultar',
                  ),
              p.status === 'agotado'
                ? h(
                    'button',
                    {
                      class: 'ghost',
                      type: 'button',
                      onclick: (e) => cambiar(e.currentTarget, p, { status: 'publicado' }, 'Producto disponible.'),
                    },
                    'Quitar agotado',
                  )
                : h(
                    'button',
                    {
                      class: 'ghost',
                      type: 'button',
                      onclick: (e) =>
                        cambiar(e.currentTarget, p, { status: 'agotado' }, 'Producto marcado como agotado.'),
                    },
                    'Agotado',
                  ),
              h(
                'button',
                {
                  class: 'ghost icono',
                  type: 'button',
                  'aria-label': 'Subir ' + nombreLinea(p.brand, p.model),
                  disabled: i === 0,
                  onclick: (e) =>
                    conBoton(e.currentTarget, () =>
                      guardar(datos, actual, moverProducto(lista, p.id, -1), ctx, 'Orden guardado.'),
                    ),
                },
                '↑',
              ),
              h(
                'button',
                {
                  class: 'ghost icono',
                  type: 'button',
                  'aria-label': 'Bajar ' + nombreLinea(p.brand, p.model),
                  disabled: i === lista.length - 1,
                  onclick: (e) =>
                    conBoton(e.currentTarget, () =>
                      guardar(datos, actual, moverProducto(lista, p.id, 1), ctx, 'Orden guardado.'),
                    ),
                },
                '↓',
              ),
            ),
          ),
        ),
      ),
    ),
  );
}

// ---------- Editor ----------

function abrirEditor(p, datos, clave, ctx) {
  const dialogo = $('#editor');
  const nuevo = !p;
  const entrada = (name, attrs = {}) => h('input', { name, value: p?.[name] ?? '', ...attrs });
  const fotoActual = { photo: p?.photo || '', photoBox: p?.photoBox || '' };
  const vista = h('img', { src: fotoActual.photo, alt: 'Vista previa de la foto' });
  const f = h(
    'form',
    { method: 'dialog', novalidate: true },
    h(
      'h2',
      { id: 'editorTitulo' },
      nuevo ? `Nuevo producto · ${CATALOGOS[clave].nombre}` : `Editar ${nombreLinea(p.brand, p.model)}`,
    ),
    h(
      'div',
      { class: 'form-grid' },
      campo('ID único (sin espacios)', entrada('id', { required: true, pattern: '[a-z0-9_-]+', readOnly: !nuevo })),
      campo('Marca', entrada('brand', { required: true, maxlength: 80 })),
      campo('Referencia / nombre', entrada('model', { required: true, maxlength: 100 })),
      campo('Cantidad de puffs', entrada('puffs', { maxlength: 80 })),
      campo(
        'Precio de venta COP',
        entrada('price', { type: 'number', min: 1, step: 1, required: true, inputmode: 'numeric' }),
      ),
      campo('Costo unitario COP', entrada('cost', { type: 'number', min: 0, step: 1, inputmode: 'numeric' })),
      campo(
        'Estado',
        h(
          'select',
          { name: 'status', value: p?.status || 'publicado' },
          Object.entries(ESTADOS_PRODUCTO).map(([k, v]) => h('option', { value: k }, v)),
        ),
      ),
      campo('Orden en el catálogo', entrada('order', { type: 'number', min: 0, max: 9999, inputmode: 'numeric' })),
      campo(
        'Descripción',
        h('textarea', { name: 'description', maxlength: 600, value: p?.description || '' }),
        'field wide',
      ),
      ...CAMPOS_FICHA.map(([k, etiqueta]) =>
        campo(etiqueta, h('input', { name: 'ficha_' + k, maxlength: 200, value: p?.ficha?.[k] || '' })),
      ),
      campo(
        'Sabores disponibles (uno por línea)',
        h('textarea', { name: 'flavors', rows: 6, value: (p?.flavors || []).join('\n') }),
        'field wide',
      ),
      campo(
        'Foto del dispositivo (se comprime a WebP ≤ 400 KB)',
        h('input', { name: 'deviceFile', type: 'file', accept: 'image/jpeg,image/png,image/webp' }),
      ),
      campo(
        'Foto de la caja (se comprime a WebP ≤ 400 KB)',
        h('input', { name: 'boxFile', type: 'file', accept: 'image/jpeg,image/png,image/webp' }),
      ),
    ),
    h(
      'div',
      { id: 'productPreview' },
      vista,
      h('p', { class: 'tiny muted', id: 'fotoInfo' }, fotoActual.photo ? 'Foto actual' : 'Sin foto'),
    ),
    h(
      'div',
      { class: 'actions' },
      h('button', { class: 'primary', type: 'submit', value: 'guardar' }, 'Guardar producto'),
      h('button', { class: 'ghost', type: 'button', onclick: () => dialogo.close() }, 'Cerrar'),
    ),
  );
  const comprimidas = {};
  for (const [input, destino] of [
    ['deviceFile', 'photo'],
    ['boxFile', 'photoBox'],
  ])
    f.elements[input].addEventListener('change', async (e) => {
      const archivo = e.target.files[0];
      delete comprimidas[destino];
      if (!archivo) return;
      const info = f.querySelector('#fotoInfo');
      info.textContent = 'Comprimiendo…';
      try {
        comprimidas[destino] = await comprimirFoto(archivo);
        if (destino === 'photo') vista.src = comprimidas[destino];
        info.textContent = `Foto lista: ${Math.round((comprimidas[destino].length * 0.75) / 1024)} KB en WebP (se sube al guardar).`;
      } catch (err) {
        e.target.value = '';
        info.textContent = err.message;
        aviso(err.message, true);
      }
    });
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    conBoton(e.submitter, async () => {
      const valores = Object.fromEntries(
        [
          'id',
          'brand',
          'model',
          'puffs',
          'price',
          'cost',
          'status',
          'order',
          'description',
          'flavors',
          ...CAMPOS_FICHA.map(([k]) => 'ficha_' + k),
        ].map((k) => [k, f.elements[k].value]),
      );
      // Valida antes de subir fotos para no dejar imágenes huérfanas.
      productoDesdeFormulario(valores, p || {});
      const lista = ordenados(datos[clave]);
      if (nuevo && lista.some((x) => x.id === valores.id.trim()))
        throw Error('Ya existe un producto con ese ID en este catálogo.');
      const fotos = { ...fotoActual };
      for (const k of ['photo', 'photoBox'])
        if (comprimidas[k]) fotos[k] = (await post('uploadPhoto', { image: comprimidas[k] })).url;
      const producto = productoDesdeFormulario({ ...valores, ...fotos }, p || { accent: '#6ad5ff' });
      const nuevaLista = nuevo ? [...lista, producto] : lista.map((x) => (x.id === p.id ? producto : x));
      await guardar(datos, clave, nuevaLista, ctx, 'Producto guardado y publicado.');
      dialogo.close();
    });
  });
  dialogo.replaceChildren(f);
  dialogo.showModal();
}
