// Resumen: métricas de ventas según el rol, tarjetas por estado, aviso de reservas e indicador de configuración.
import { get } from '../api.js';
import { dinero, h, poner, tabla } from '../dom.js';
import { avisoFichaTecnica, estadoConfiguracion, tarjetasResumen } from '../configuracion.js';
import { mesColombia, nombreLinea, productosSinFichaCompleta } from '../logica.js';
import { barrasVentas, proporcion, textoVariacion } from '../metricas.js';
import { fechaHoraColombia } from '../../comun/formato.js';

const kpi = (etiqueta, valor, nota) =>
  h('div', { class: 'kpi' }, h('small', {}, etiqueta), h('b', {}, valor), nota ? h('small', {}, nota) : null);

function pintarVentas(m) {
  return h(
    'section',
    { class: 'tablero', 'aria-labelledby': 'ventasTitulo' },
    h('h3', { id: 'ventasTitulo' }, 'Ventas del mes'),
    h(
      'div',
      { class: 'kpis' },
      kpi('Ventas', dinero(m.ventas.total), textoVariacion(m.ventas.variacion)),
      kpi('Pedidos vendidos', m.ventas.pedidos),
      kpi('Ticket promedio', dinero(m.ventas.ticket)),
      kpi('Utilidad', dinero(m.rentabilidad.utilidad), 'Margen ' + m.rentabilidad.margen + ' %'),
    ),
  );
}

function pintarTendencia(dias) {
  const barras = barrasVentas(dias);
  const mejor = barras.reduce((a, b) => (b.total > a.total ? b : a), { dia: 0, total: 0 });
  const resumen = mejor.total
    ? `Ventas por día. Mejor día: el ${mejor.dia}, con ${dinero(mejor.total)}.`
    : 'Ventas por día. Aún no hay ventas este mes.';
  const grafica = h(
    'div',
    { class: 'barras', role: 'img', 'aria-label': resumen },
    barras.map((d) => {
      const barra = h('span', { class: 'barra-valor' });
      barra.style.setProperty('--v', String(d.altura));
      return h('div', { class: 'barra', title: `Día ${d.dia}: ${dinero(d.total)}` }, barra);
    }),
  );
  return h(
    'section',
    { class: 'tablero', 'aria-labelledby': 'tendenciaTitulo' },
    h('h3', { id: 'tendenciaTitulo' }, 'Tendencia del mes'),
    grafica,
    h('p', { class: 'tiny muted' }, resumen),
  );
}

function pintarMetodos(m) {
  const total = m.nequi + m.breb;
  const fila = (nombre, valor, pedidos) => {
    const relleno = h('span', { class: 'medidor-valor' });
    relleno.style.setProperty('--v', String(proporcion(valor, total)));
    return h(
      'div',
      { class: 'metodo' },
      h('div', { class: 'metodo-datos' }, h('span', {}, nombre), h('b', {}, dinero(valor))),
      h('div', { class: 'medidor' }, relleno),
      h('small', {}, pedidos + (pedidos === 1 ? ' pedido' : ' pedidos')),
    );
  };
  return h(
    'section',
    { class: 'tablero', 'aria-labelledby': 'metodosTitulo' },
    h('h3', { id: 'metodosTitulo' }, 'Nequi y Bre-B'),
    fila('Nequi', m.nequi, m.pedidosNequi),
    fila('Bre-B', m.breb, m.pedidosBreb),
  );
}

function pintarPorVencer(lista) {
  return h(
    'section',
    { class: 'tablero', 'aria-labelledby': 'vencerTitulo' },
    h('h3', { id: 'vencerTitulo' }, 'Pendientes que vencen hoy'),
    lista.length
      ? tabla(
          ['Pedido', 'Vence', 'Total'],
          lista.map((p) => [p.numero, fechaHoraColombia(p.expiraEn), dinero(p.total)]),
        )
      : h('p', { class: 'muted' }, 'Ningún pedido vence hoy.'),
  );
}

function pintarTop(titulo, id, filas, conSabor) {
  return h(
    'section',
    { class: 'tablero', 'aria-labelledby': id },
    h('h3', { id }, titulo),
    filas.length
      ? tabla(
          conSabor ? ['Producto', 'Sabor', 'Unidades'] : ['Producto', 'Unidades', 'Total'],
          filas.map((x) =>
            conSabor
              ? [nombreLinea(x.marca, x.modelo), x.sabor, x.unidades]
              : [nombreLinea(x.marca, x.modelo), x.unidades, dinero(x.total)],
          ),
        )
      : h('p', { class: 'muted' }, 'Sin ventas registradas en el mes.'),
  );
}

function pintarRentabilidad(m) {
  return h(
    'section',
    { class: 'tablero', 'aria-labelledby': 'rentaTitulo' },
    h('h3', { id: 'rentaTitulo' }, 'Rentabilidad'),
    h(
      'div',
      { class: 'kpis' },
      kpi('Costos de lo vendido', dinero(m.rentabilidad.costos)),
      kpi('Gastos del mes', dinero(m.rentabilidad.gastos)),
      kpi('Utilidad', dinero(m.rentabilidad.utilidad)),
      kpi('Margen', m.rentabilidad.margen + ' %'),
    ),
  );
}

export async function render(c, { rol }) {
  const mes = mesColombia();
  const [dash, inv] = await Promise.all([
    get('dashboard', { month: mes }),
    rol === 'encargado' ? null : get('inventory').catch(() => null),
  ]);
  const m = dash.metricas || {};
  poner(
    c,
    h('h2', {}, 'Resumen de operación'),
    h('p', { class: 'tiny muted' }, 'Pedidos del mes ' + mes + ' (hora de Colombia).'),
    inv?.umbralSuperado ? avisoReservas(inv.reservadas) : null,
    m.ventas ? pintarVentas(m) : null,
    m.dias ? pintarTendencia(m.dias) : null,
    h(
      'div',
      { class: 'tableros-dos' },
      m.metodos ? pintarMetodos(m.metodos) : null,
      m.porVencer ? pintarPorVencer(m.porVencer) : null,
    ),
    m.topReferencias
      ? h(
          'div',
          { class: 'tableros-dos' },
          pintarTop('Productos más vendidos', 'topProductos', m.topReferencias, false),
          pintarTop('Sabores más vendidos', 'topSabores', m.topSabores, true),
        )
      : null,
    m.rentabilidad ? pintarRentabilidad(m) : null,
    h(
      'section',
      { class: 'tablero', 'aria-labelledby': 'operacionTitulo' },
      h('h3', { id: 'operacionTitulo' }, 'Operación'),
      h(
        'div',
        { class: 'grid' },
        tarjetasResumen(dash.summary, rol).map((t) =>
          h('div', { class: 'stat' }, h('b', {}, t.valor), h('small', {}, t.etiqueta)),
        ),
      ),
    ),
    h(
      'p',
      { class: 'notice' },
      'Los pagos se verifican manualmente. Una captura no prueba que el dinero haya ingresado.',
    ),
  );
  if (rol === 'principal') {
    const caja = h('div', { 'aria-live': 'polite' }, h('p', { class: 'muted' }, 'Comprobando configuración…'));
    c.append(
      h(
        'section',
        { class: 'config', 'aria-labelledby': 'configTitulo' },
        h('h3', { id: 'configTitulo' }, 'Configuración para publicar'),
        caja,
      ),
    );
    get('configStatus')
      .then((d) => pintarConfig(caja, estadoConfiguracion(d)))
      .catch(() => pintarConfig(caja, null));
    // Aviso no bloqueante: la ficha técnica incompleta no impide publicar.
    get('catalog')
      .then((d) => {
        const aviso = avisoFichaTecnica(productosSinFichaCompleta(d));
        if (aviso) caja.after(h('p', { class: 'notice' }, aviso + '.'));
      })
      .catch(() => {});
  }
}

export const avisoReservas = (n) =>
  h(
    'p',
    { class: 'notice alerta', role: 'alert' },
    h('strong', {}, 'Reservas por encima del umbral: '),
    `${Number(n) || 0} unidades reservadas en pedidos pendientes. Revisa los pedidos sin pagar.`,
  );

function pintarConfig(caja, estado) {
  if (!estado) return poner(caja, h('p', { class: 'notice' }, 'No se pudo comprobar la configuración.'));
  poner(
    caja,
    estado.criticos.length
      ? h(
          'p',
          { class: 'notice alerta', role: 'alert' },
          h('strong', {}, 'Falta configurar: ' + estado.criticos.join(', ') + '.'),
          ' La tienda no debe publicarse hasta resolverlo.',
        )
      : '',
    h(
      'div',
      { class: 'grid config-grid' },
      estado.filas.map((f) =>
        h(
          'div',
          { class: 'stat' },
          h('span', { class: 'pill ' + (f.ok ? 'ok' : 'warn') }, f.ok ? 'Configurado' : 'Falta'),
          h('strong', {}, f.nombre),
          h('small', {}, f.detalle),
        ),
      ),
    ),
  );
}
