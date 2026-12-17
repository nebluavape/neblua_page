// Reportes por mes (solo principal, ADR-027). Costos, utilidad y margen solo si el servidor los envía.
import { get } from '../api.js';
import { campo, conBoton, descargarCsv, dinero, h, tabla, poner } from '../dom.js';
import { filasCsvReporte, mesColombia, modoTexto, nombreLinea, tarjetasReporte } from '../logica.js';

let mes = '';

export async function render(c) {
  mes ||= mesColombia();
  const d = await get('reports', { month: mes });
  pintar(c, d.report || {});
}

function pintar(c, r) {
  const entrada = h('input', { type: 'month', value: mes });
  entrada.addEventListener('change', () =>
    conBoton(entrada, async () => {
      mes = entrada.value || mesColombia();
      const d = await get('reports', { month: mes });
      pintar(c, d.report || {});
    }),
  );
  const tarjetas = tarjetasReporte(r);
  const productos = Array.isArray(r.productos) ? r.productos : [];
  poner(
    c,
    h('h2', {}, 'Reportes'),
    h(
      'div',
      { class: 'toolbar' },
      campo('Mes', entrada),
      h(
        'button',
        {
          class: 'ghost',
          type: 'button',
          disabled: !tarjetas,
          onclick: () => descargarCsv(filasCsvReporte(r), `neblua_reporte_${mes}.csv`),
        },
        'Exportar CSV',
      ),
    ),
    tarjetas
      ? h(
          'div',
          { class: 'grid' },
          tarjetas.map((t) =>
            h(
              'div',
              { class: 'stat' },
              h('b', {}, t.dinero ? dinero(t.valor) : t.valor),
              h('small', {}, t.etiqueta),
              t.nota ? h('small', {}, t.nota) : null,
            ),
          ),
        )
      : h('p', { class: 'notice' }, 'El reporte de este mes aún no está disponible en el formato nuevo.'),
    tarjetas
      ? h(
          'p',
          { class: 'tiny muted' },
          `Ventas: pedidos con pago confirmado, enviados o entregados del mes. Pedidos del mes: ${r.pedidos ?? '—'}.`,
        )
      : null,
    h('h3', { class: 'separado' }, 'Productos vendidos'),
    productos.length
      ? tabla(
          ['Producto', 'Sabor', 'Modo', 'Unidades', 'Total'],
          productos.map((x) => [
            nombreLinea(x.marca, x.modelo),
            x.sabor,
            modoTexto(x.modo),
            x.unidades,
            dinero(x.total),
          ]),
        )
      : h('p', { class: 'muted' }, 'Sin ventas registradas en el mes.'),
    'costos' in r ? h('p', { class: 'tiny muted' }, 'Los costos usan el costo registrado al crear cada pedido.') : null,
  );
}
