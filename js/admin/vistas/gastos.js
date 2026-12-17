// Gastos (principal y respaldo): registro y lista por mes.
import { get, post } from '../api.js';
import { aviso, campo, conBoton, descargarCsv, dinero, h, tabla, poner } from '../dom.js';
import { mesColombia } from '../logica.js';

let mes = '';
const opciones = (lista) => lista.map((x) => h('option', {}, x));

export async function render(c, ctx) {
  mes ||= mesColombia();
  const gastos = (await get('expenses')).expenses || [];
  const hoy = new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 10);
  const f = h(
    'form',
    { class: 'form-grid' },
    campo('Fecha', h('input', { name: 'date', type: 'date', value: hoy, required: true })),
    campo('Concepto', h('input', { name: 'concept', required: true, maxlength: 150 })),
    campo(
      'Categoría',
      h('select', { name: 'category' }, opciones(['Pedidos', 'Transporte', 'General', 'Garantías', 'Otros'])),
    ),
    campo('Valor COP', h('input', { name: 'amount', type: 'number', min: 1, required: true, inputmode: 'numeric' })),
    campo('Método', h('select', { name: 'method' }, opciones(['Efectivo', 'Transferencia', 'Nequi', 'Bre-B', 'Otro']))),
    campo('Observaciones', h('input', { name: 'notes', maxlength: 300 })),
    h('div', { class: 'actions wide' }, h('button', { class: 'primary', type: 'submit' }, 'Registrar gasto')),
  );
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    conBoton(e.submitter, async () => {
      const datos = Object.fromEntries(new FormData(f));
      datos.amount = Number(datos.amount);
      await post('expense', datos);
      aviso('Gasto guardado.');
      await ctx.recargar();
    });
  });
  const lista = h('div');
  const total = h('strong');
  const pintar = () => {
    const delMes = gastos.filter((x) => String(x.date || '').startsWith(mes));
    total.textContent = 'Total: ' + dinero(delMes.reduce((n, x) => n + (Number(x.amount) || 0), 0));
    poner(
      lista,
      delMes.length
        ? tabla(
            ['Fecha', 'Concepto', 'Categoría', 'Valor', 'Responsable'],
            delMes.map((x) => [
              x.date,
              [x.concept, x.notes ? h('small', {}, x.notes) : null],
              `${x.category} · ${x.method}`,
              dinero(x.amount),
              x.by,
            ]),
          )
        : h('p', { class: 'muted' }, 'Sin gastos en el mes.'),
    );
    return delMes;
  };
  const entrada = h('input', {
    type: 'month',
    value: mes,
    onchange: (e) => ((mes = e.target.value || mesColombia()), pintar()),
  });
  poner(
    c,
    h('h2', {}, 'Gastos'),
    f,
    h('hr', { class: 'separador' }),
    h(
      'div',
      { class: 'toolbar' },
      campo('Mes', entrada),
      total,
      h(
        'button',
        {
          class: 'ghost',
          type: 'button',
          onclick: () => {
            const filas = pintar();
            descargarCsv(
              filas.length
                ? [
                    ['Fecha', 'Concepto', 'Categoría', 'Valor', 'Método', 'Observaciones', 'Responsable'],
                    ...filas.map((x) => [x.date, x.concept, x.category, x.amount, x.method, x.notes, x.by]),
                  ]
                : [],
              `neblua_gastos_${mes}.csv`,
            );
          },
        },
        'Exportar CSV',
      ),
    ),
    lista,
  );
  pintar();
}
