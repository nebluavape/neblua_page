// Stock por producto y sabor. Principal: +1/−1, fijar y carga masiva. Respaldo y encargado: solo ven.
import { get, post, request } from '../api.js';
import { aviso, campo, conBoton, h, poner } from '../dom.js';
import { filasDesdeFormulario, filasStock, nombreLinea, parsearCsvStock } from '../logica.js';
import { avisoReservas } from './resumen.js';

export async function render(c, ctx) {
  const principal = ctx.rol === 'principal';
  const [inv, cat] = await Promise.all([
    get('inventory'),
    // Quien no es principal no lee el catálogo privado: usa el público (sin costos) para los nombres.
    principal ? get('catalog') : request('/.netlify/functions/site-config').catch(() => ({})),
  ]);
  const productos = [...(cat.catalog || []), ...(cat.cards || [])];
  const filas = filasStock(productos, inv.stock || {});
  const sinStock = filas.filter((f) => f.disponible === 0);
  const lista = h('div', { class: 'stocklist' });
  const filtro = h('input', { type: 'search', placeholder: 'Producto o sabor', autocomplete: 'off' });
  const pintar = () => {
    const q = filtro.value.trim().toLocaleLowerCase('es');
    const visibles = filas.filter((f) => !q || (f.nombre + ' ' + f.sabor).toLocaleLowerCase('es').includes(q));
    poner(lista, ...visibles.map((f) => fila(f, principal, ctx)));
    if (!visibles.length) lista.append(h('p', { class: 'muted' }, 'Sin resultados.'));
  };
  filtro.addEventListener('input', pintar);

  poner(
    c,
    h('h2', {}, 'Stock'),
    h(
      'p',
      { class: 'muted' },
      'Un sabor sin stock registrado cuenta como agotado. El stock se comparte entre el catálogo normal y Compra 5+.',
    ),
    inv.umbralSuperado ? avisoReservas(inv.reservadas) : null,
    h(
      'div',
      { class: 'grid' },
      Number.isFinite(inv.reservadas)
        ? h(
            'div',
            { class: 'stat' },
            h('b', {}, inv.reservadas),
            h('small', {}, 'Unidades reservadas en pedidos pendientes'),
          )
        : null,
      h('div', { class: 'stat' }, h('b', {}, sinStock.length), h('small', {}, 'Sabores sin stock')),
      h('div', { class: 'stat' }, h('b', {}, filas.length - sinStock.length), h('small', {}, 'Sabores con stock')),
    ),
    principal ? cargaMasiva(productos, ctx) : null,
    h('h3', { class: 'separado' }, 'Disponible por sabor'),
    h('div', { class: 'toolbar' }, campo('Filtrar', filtro, 'field crece')),
    lista,
    sinStock.length
      ? h(
          'details',
          { class: 'sinstock' },
          h('summary', {}, `Sabores sin stock (${sinStock.length})`),
          h(
            'ul',
            {},
            sinStock.map((f) => h('li', {}, `${f.nombre} · ${f.sabor}`)),
          ),
        )
      : null,
  );
  pintar();
}

function fila(f, principal, ctx) {
  const disponible = h('strong', { class: 'cantidad' + (f.disponible ? '' : ' cero') }, f.disponible);
  const nombre = h('div', { class: 'stocknombre' }, h('strong', {}, f.nombre), h('small', {}, f.sabor));
  if (!principal) return h('div', { class: 'stockrow solo-ver' }, nombre, disponible);
  const mover = (boton, kind, qty) =>
    conBoton(boton, async () => {
      const d = await post('stock', { id: f.id, flavor: f.sabor, kind, qty });
      f.disponible = d.stock;
      disponible.textContent = d.stock;
      disponible.classList.toggle('cero', !d.stock);
      aviso(`${f.nombre} · ${f.sabor}: ${d.stock} disponibles.`);
    });
  const fijar = h('input', {
    type: 'number',
    min: 0,
    max: 100000,
    inputmode: 'numeric',
    'aria-label': `Fijar stock de ${f.nombre} ${f.sabor}`,
    placeholder: 'Fijar',
  });
  return h(
    'div',
    { class: 'stockrow' },
    nombre,
    disponible,
    h(
      'div',
      { class: 'stockbotones' },
      h(
        'button',
        {
          class: 'ghost icono',
          type: 'button',
          'aria-label': `Restar 1 a ${f.nombre} ${f.sabor}`,
          onclick: (e) => (f.disponible > 0 ? mover(e.currentTarget, 'salida', 1) : aviso('Ya está en 0.', true)),
        },
        '−1',
      ),
      h(
        'button',
        {
          class: 'ghost icono',
          type: 'button',
          'aria-label': `Sumar 1 a ${f.nombre} ${f.sabor}`,
          onclick: (e) => mover(e.currentTarget, 'entrada', 1),
        },
        '+1',
      ),
      fijar,
      h(
        'button',
        {
          class: 'ghost',
          type: 'button',
          onclick: (e) => {
            const n = Number(fijar.value);
            if (fijar.value === '' || !Number.isSafeInteger(n) || n < 0)
              return aviso('Escribe una cantidad entera.', true);
            mover(e.currentTarget, 'ajuste', n).then(() => (fijar.value = ''));
          },
        },
        'Fijar',
      ),
    ),
  );
}

// ---------- Carga masiva (stockBulk) ----------

function cargaMasiva(productos, ctx) {
  const resultado = h('div', { 'aria-live': 'polite' });
  const modo = h(
    'select',
    {},
    h('option', { value: 'ajuste' }, 'Fijar cantidades (ajuste)'),
    h('option', { value: 'entrada' }, 'Sumar al stock (entrada)'),
  );
  const enviar = async (boton, filas) => {
    if (!filas.length) return aviso('No hay filas para aplicar.', true);
    const verbo = modo.value === 'ajuste' ? 'fijar' : 'sumar';
    if (!confirm(`¿${verbo[0].toUpperCase() + verbo.slice(1)} el stock de ${filas.length} sabores?`)) return;
    await conBoton(boton, async () => {
      try {
        const d = await post('stockBulk', {
          modo: modo.value,
          filas: filas.map(({ id, sabor, cantidad }) => ({ id, sabor, cantidad })),
        });
        aviso(`Stock actualizado: ${d.aplicadas ?? filas.length} filas.`);
        await ctx.recargar();
      } catch (e) {
        // El servidor numera las filas enviadas (1..n): se traducen a la línea del CSV o al sabor.
        const errores = (e.datos?.errores || []).map((x) => {
          const f = filas[x.fila - 1];
          return { error: x.error, fila: f?.fila ?? (f ? 0 : x.fila), sabor: f && !f.fila ? f.sabor : '' };
        });
        mostrarErrores(resultado, errores, e.message);
        throw e;
      }
    });
  };

  // CSV pegado
  const texto = h('textarea', { rows: 6, placeholder: 'id,sabor,cantidad\nmi-producto,Mango,10', spellcheck: false });
  let previa = null;
  const btnAplicar = h(
    'button',
    { class: 'primary', type: 'button', disabled: true, onclick: (e) => enviar(e.currentTarget, previa.filas) },
    'Aplicar CSV',
  );
  const revisar = () => {
    previa = parsearCsvStock(texto.value);
    btnAplicar.disabled = !previa.filas.length || previa.errores.length > 0;
    if (previa.errores.length)
      return mostrarErrores(resultado, previa.errores, 'Corrige estas filas antes de aplicar:');
    poner(
      resultado,
      h(
        'p',
        { class: 'notice' },
        `${previa.filas.length} filas listas para ${modo.value === 'ajuste' ? 'fijar' : 'sumar'}.`,
      ),
      h(
        'ul',
        { class: 'previa' },
        previa.filas.slice(0, 50).map((f) => h('li', {}, `${f.id} · ${f.sabor} → ${f.cantidad}`)),
      ),
      previa.filas.length > 50 ? h('p', { class: 'tiny muted' }, `… y ${previa.filas.length - 50} más.`) : null,
    );
  };
  texto.addEventListener('input', () => (btnAplicar.disabled = true));

  // Formulario por producto
  const unicos = new Map(productos.map((p) => [p.id, p]));
  const elegir = h(
    'select',
    {},
    h('option', { value: '' }, 'Elige un producto'),
    [...unicos.values()].map((p) => h('option', { value: p.id }, nombreLinea(p.brand, p.model))),
  );
  const campos = h('div', { class: 'form-grid' });
  elegir.addEventListener('change', () => {
    const p = unicos.get(elegir.value);
    // Sabores de los dos catálogos para ese id (comparten stock).
    const sabores = [...new Set(productos.filter((x) => x.id === elegir.value).flatMap((x) => x.flavors || []))];
    poner(
      campos,
      ...(p
        ? sabores.map((s) =>
            campo(s, h('input', { type: 'number', min: 0, max: 100000, inputmode: 'numeric', dataset: { sabor: s } })),
          )
        : []),
    );
  });
  const aplicarForm = (e) => {
    const valores = Object.fromEntries([...campos.querySelectorAll('input')].map((i) => [i.dataset.sabor, i.value]));
    const r = filasDesdeFormulario(elegir.value, valores);
    if (r.errores.length) return aviso('Cantidad inválida en: ' + r.errores.map((x) => x.sabor).join(', '), true);
    enviar(e.currentTarget, r.filas);
  };

  return h(
    'section',
    { class: 'masiva' },
    h('h3', { class: 'separado' }, 'Carga masiva'),
    h('div', { class: 'toolbar' }, campo('Modo', modo)),
    h(
      'details',
      { open: true },
      h('summary', {}, 'Por producto (un campo por sabor)'),
      h('div', { class: 'toolbar' }, campo('Producto', elegir, 'field crece')),
      campos,
      h(
        'div',
        { class: 'actions' },
        h('button', { class: 'primary', type: 'button', onclick: aplicarForm }, 'Aplicar a este producto'),
      ),
    ),
    h(
      'details',
      {},
      h('summary', {}, 'Pegar CSV (id,sabor,cantidad)'),
      campo('Filas CSV (encabezado opcional; separador , o ;)', texto, 'field wide'),
      h(
        'div',
        { class: 'actions' },
        h('button', { class: 'ghost', type: 'button', onclick: revisar }, 'Vista previa'),
        btnAplicar,
      ),
    ),
    resultado,
  );
}

function mostrarErrores(caja, errores, titulo) {
  poner(
    caja,
    h('p', { class: 'notice alerta', role: 'alert' }, titulo),
    Array.isArray(errores) && errores.length
      ? h(
          'ul',
          { class: 'errores' },
          errores.map((x) =>
            h('li', {}, (x.fila ? `Fila ${x.fila}: ` : x.sabor ? `${x.sabor}: ` : '') + (x.error || '')),
          ),
        )
      : null,
  );
}
