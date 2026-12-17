// Pedidos (forma v31): lista del mes con filtros y detalle con las acciones que permite el servidor.
import { get, post } from '../api.js';
import { aviso, campo, conBoton, dinero, h, poner } from '../dom.js';
import { botonesPedido, ESTADOS, filtrarPedidos, mesColombia, modoTexto, nombreLinea } from '../logica.js';
import { fechaHoraColombia } from '../../comun/formato.js';
import { waLink } from '../../tienda/whatsapp.js';
import { avisoReservas } from './resumen.js';

const ESTADOS_ENCARGADO = ['pago_confirmado', 'enviado', 'entregado'];
const filtros = { mes: '', estado: 'todos', q: '' };

const fecha = (v) => fechaHoraColombia(v) || '—';
const pill = (estado) => h('span', { class: 'pill estado-' + estado }, ESTADOS[estado] || String(estado ?? ''));
const lineaItem = (i) =>
  `${nombreLinea(i.marca, i.modelo)} · ${i.sabor} × ${i.cantidad}${i.modo === 'bulk' ? ' (Compra 5+)' : ''}`;

export async function render(c, ctx) {
  filtros.mes ||= mesColombia();
  const d = await get('orders', { month: filtros.mes });
  pintarLista(c, ctx, d);
}

function pintarLista(c, ctx, d) {
  const pedidos = Array.isArray(d.orders) ? d.orders : [];
  const estados = ctx.rol === 'encargado' ? ESTADOS_ENCARGADO : Object.keys(ESTADOS);
  const lista = h('div', { class: 'lista-pedidos' });
  const contador = h('p', { class: 'tiny muted', 'aria-live': 'polite' });
  const pintar = () => {
    const visibles = filtrarPedidos(pedidos, filtros);
    contador.textContent = `${visibles.length} de ${pedidos.length} pedidos del mes`;
    poner(
      lista,
      ...(visibles.length
        ? visibles.slice(0, 200).map((p) => tarjeta(p, () => abrir(c, ctx, p.numero)))
        : [h('p', { class: 'muted' }, 'No hay pedidos con esos filtros.')]),
    );
  };
  const mes = h('input', { type: 'month', value: filtros.mes });
  mes.addEventListener('change', async () => {
    filtros.mes = mes.value || mesColombia();
    await conBoton(mes, async () => {
      const nuevo = await get('orders', { month: filtros.mes });
      poner(c);
      pintarLista(c, ctx, nuevo);
    });
  });
  const estado = h(
    'select',
    { value: filtros.estado, onchange: (e) => ((filtros.estado = e.target.value), pintar()) },
    h('option', { value: 'todos' }, 'Todos los estados'),
    estados.map((k) => h('option', { value: k }, ESTADOS[k])),
  );
  const buscar = h('input', {
    type: 'search',
    value: filtros.q,
    placeholder: 'NV-…',
    autocomplete: 'off',
    oninput: (e) => ((filtros.q = e.target.value), pintar()),
  });
  poner(
    c,
    h('h2', {}, 'Pedidos'),
    d.umbralSuperado ? avisoReservas(d.reservadas) : null,
    Number.isFinite(d.reservadas) && !d.umbralSuperado
      ? h('p', { class: 'tiny muted' }, `Unidades reservadas en pedidos pendientes: ${d.reservadas}.`)
      : null,
    h(
      'div',
      { class: 'toolbar' },
      campo('Mes', mes),
      campo('Estado', estado),
      campo('Buscar por código', buscar, 'field crece'),
    ),
    contador,
    lista,
  );
  pintar();
}

function tarjeta(p, onAbrir) {
  const items = Array.isArray(p.items) ? p.items : [];
  return h(
    'article',
    { class: 'order' },
    h('div', { class: 'orderhead' }, h('strong', {}, p.numero), pill(p.estado)),
    h('p', { class: 'tiny muted' }, fecha(p.creadoEn)),
    h('p', { class: 'cliente' }, [p.cliente?.nombre, p.cliente?.ciudad].filter(Boolean).join(' · ')),
    h(
      'ul',
      { class: 'items' },
      items.map((i) => h('li', {}, lineaItem(i))),
    ),
    h(
      'div',
      { class: 'orderfoot' },
      'total' in p
        ? h('strong', {}, dinero(p.total))
        : h('span', { class: 'tiny muted' }, (p.unidades ?? '') + ' unidades'),
      h('button', { class: 'ghost', type: 'button', onclick: onAbrir }, 'Ver detalle'),
    ),
  );
}

// ---------- Detalle ----------

async function abrir(c, ctx, numero) {
  poner(c, h('p', { class: 'muted' }, 'Cargando pedido…'));
  try {
    const d = await get('order', { numero });
    pintarDetalle(c, ctx, d);
    c.scrollIntoView({ block: 'start' });
  } catch (e) {
    poner(c, h('p', {}, e.message), volver(ctx));
  }
}

const volver = (ctx) =>
  h('button', { class: 'ghost', type: 'button', onclick: () => ctx.recargar() }, '← Volver a pedidos');

function dato(etiqueta, valor) {
  return valor === undefined || valor === null || valor === ''
    ? null
    : h('div', { class: 'dato' }, h('dt', {}, etiqueta), h('dd', {}, valor));
}

function pintarDetalle(c, ctx, d) {
  const p = d.order || {},
    items = Array.isArray(p.items) ? p.items : [],
    cliente = p.cliente || {};
  const botones = botonesPedido(d);
  const zonaForm = h('div', { class: 'zona-accion' });
  const ejecutar = async (boton, accion, payload, ok) =>
    conBoton(boton, async () => {
      await post(accion, payload);
      aviso(ok);
      await abrir(c, ctx, p.numero);
    });

  const formularios = {
    pago_confirmado: () => {
      const f = h(
        'form',
        { class: 'form-accion' },
        h('h3', {}, 'Confirmar pago'),
        h('p', { class: 'tiny muted' }, 'Verifica el dinero directamente en la cuenta antes de confirmar.'),
        h(
          'fieldset',
          { class: 'metodos' },
          h('legend', {}, 'Método de pago'),
          h('label', {}, h('input', { type: 'radio', name: 'metodo', value: 'nequi', required: true }), 'Nequi'),
          h('label', {}, h('input', { type: 'radio', name: 'metodo', value: 'breb' }), 'Bre-B'),
        ),
        campo('Nota (opcional)', h('input', { name: 'nota', maxlength: 300 })),
        h('div', { class: 'actions' }, h('button', { class: 'primary', type: 'submit' }, 'Confirmar pago recibido')),
      );
      f.addEventListener('submit', (e) => {
        e.preventDefault();
        const metodo = f.elements.metodo.value;
        if (!metodo) return aviso('Elige Nequi o Bre-B.', true);
        ejecutar(
          e.submitter,
          'transition',
          { numero: p.numero, estado: 'pago_confirmado', datos: { metodo, nota: f.elements.nota.value } },
          'Pago confirmado.',
        );
      });
      return f;
    },
    enviado: () => {
      const f = h(
        'form',
        { class: 'form-accion' },
        h('h3', {}, 'Marcar enviado'),
        campo('Transportadora', h('input', { name: 'transportadora', required: true, maxlength: 100 })),
        campo('Número de guía', h('input', { name: 'guia', required: true, maxlength: 110 })),
        campo('Nota (opcional)', h('input', { name: 'nota', maxlength: 300 })),
        h('div', { class: 'actions' }, h('button', { class: 'primary', type: 'submit' }, 'Guardar envío')),
      );
      f.addEventListener('submit', (e) => {
        e.preventDefault();
        const { transportadora, guia, nota } = f.elements;
        ejecutar(
          e.submitter,
          'transition',
          {
            numero: p.numero,
            estado: 'enviado',
            datos: { transportadora: transportadora.value, guia: guia.value, nota: nota.value },
          },
          'Pedido marcado como enviado. Ya puedes avisar el despacho.',
        );
      });
      return f;
    },
    cancelado: () => {
      const f = h(
        'form',
        { class: 'form-accion peligro' },
        h('h3', {}, 'Cancelar y liberar stock'),
        h('p', { class: 'tiny' }, 'El pedido pasa a cancelado y sus unidades vuelven al stock. No se puede deshacer.'),
        campo('Nota (opcional)', h('input', { name: 'nota', maxlength: 300 })),
        h('div', { class: 'actions' }, h('button', { class: 'danger', type: 'submit' }, 'Sí, cancelar el pedido')),
      );
      f.addEventListener('submit', (e) => {
        e.preventDefault();
        if (!confirm(`¿Cancelar ${p.numero} y liberar su stock? No se puede deshacer.`)) return;
        ejecutar(
          e.submitter,
          'cancel',
          { numero: p.numero, datos: { nota: f.elements.nota.value } },
          'Pedido cancelado y stock liberado.',
        );
      });
      return f;
    },
  };

  const acciones = botones.map((b) => {
    if (b.wa) {
      const url = waLink(b.wa.celular, b.wa.texto);
      return url
        ? h('a', { class: b.clase + ' enlace', href: url, target: '_blank', rel: 'noopener noreferrer' }, b.etiqueta)
        : null;
    }
    return h(
      'button',
      {
        class: b.clase,
        type: 'button',
        onclick: (e) => {
          if (b.id === 'entregado') {
            if (!confirm(`¿Marcar ${p.numero} como entregado?`)) return;
            return ejecutar(
              e.currentTarget,
              'transition',
              { numero: p.numero, estado: 'entregado', datos: {} },
              'Pedido entregado.',
            );
          }
          poner(zonaForm, formularios[b.id]());
          zonaForm.querySelector('input')?.focus();
        },
      },
      b.etiqueta,
    );
  });

  const historial = Array.isArray(p.historial) ? p.historial : [];
  poner(
    c,
    volver(ctx),
    h('div', { class: 'orderhead detalle-cabeza' }, h('h2', {}, p.numero), pill(p.estado)),
    h(
      'dl',
      { class: 'datos' },
      dato('Creado', fecha(p.creadoEn)),
      p.estado === 'pendiente_pago' ? dato('Expira', fecha(p.expiraEn)) : null,
      dato('Stock', p.stock),
    ),
    h('h3', {}, 'Cliente'),
    h(
      'dl',
      { class: 'datos' },
      dato('Nombre', cliente.nombre),
      dato('Celular', cliente.celular),
      dato('Ciudad', cliente.ciudad),
      dato('Dirección', cliente.direccion),
      dato('Barrio / indicaciones', cliente.indicaciones),
    ),
    h('h3', {}, 'Productos'),
    h(
      'ul',
      { class: 'items' },
      items.map((i) =>
        h(
          'li',
          {},
          lineaItem(i),
          'subtotal' in i ? h('span', { class: 'muted' }, ' · ' + dinero(i.subtotal)) : null,
          ' ',
          h('small', {}, modoTexto(i.modo)),
        ),
      ),
    ),
    'total' in p ? h('p', { class: 'total' }, 'Total: ', h('strong', {}, dinero(p.total))) : null,
    p.pago?.metodo
      ? h(
          'dl',
          { class: 'datos' },
          dato('Pago', p.pago.metodo === 'breb' ? 'Bre-B' : 'Nequi'),
          dato('Confirmado por', p.pago.confirmadoPor),
          dato('Confirmado', fecha(p.pago.confirmadoEn)),
        )
      : null,
    p.envio?.guia || p.envio?.transportadora
      ? h(
          'dl',
          { class: 'datos' },
          dato('Transportadora', p.envio.transportadora),
          dato('Guía', p.envio.guia),
          dato('Enviado', p.envio.enviadoEn ? fecha(p.envio.enviadoEn) : ''),
          dato('Entregado', p.envio.entregadoEn ? fecha(p.envio.entregadoEn) : ''),
        )
      : null,
    acciones.length
      ? h('div', { class: 'actions acciones-pedido' }, acciones)
      : h('p', { class: 'tiny muted' }, 'No hay acciones disponibles para este pedido.'),
    zonaForm,
    h('h3', {}, 'Historial'),
    h(
      'ol',
      { class: 'historial' },
      historial.map((x) =>
        h(
          'li',
          {},
          h('strong', {}, (x.de ? (ESTADOS[x.de] || x.de) + ' → ' : '') + (ESTADOS[x.a] || x.a)),
          h('small', {}, `${fecha(x.en)} · ${x.por || ''}`),
          x.nota ? h('small', {}, x.nota) : null,
        ),
      ),
    ),
  );
}
