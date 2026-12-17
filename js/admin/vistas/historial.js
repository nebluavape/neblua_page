// Historial de auditoría (principal): v31 del mes + registros V25 en solo lectura.
import { get } from '../api.js';
import { campo, conBoton, descargarCsv, h, tabla, poner } from '../dom.js';
import { mesColombia } from '../logica.js';
import { fechaHoraColombia } from '../../comun/formato.js';

let mes = '';

export async function render(c) {
  mes ||= mesColombia();
  const d = await get('audit', { month: mes });
  pintar(c, d.audit || []);
}

function pintar(c, registros) {
  const delMes = registros.filter((x) => String(x.at || '').startsWith(mes));
  const entrada = h('input', { type: 'month', value: mes });
  entrada.addEventListener('change', () =>
    conBoton(entrada, async () => {
      mes = entrada.value || mesColombia();
      pintar(c, (await get('audit', { month: mes })).audit || []);
    }),
  );
  poner(
    c,
    h('h2', {}, 'Historial de cambios'),
    h(
      'div',
      { class: 'toolbar' },
      campo('Mes', entrada),
      h(
        'button',
        {
          class: 'ghost',
          type: 'button',
          onclick: () =>
            descargarCsv(
              delMes.length
                ? [['Fecha', 'Usuario', 'Acción', 'Detalle'], ...delMes.map((x) => [x.at, x.by, x.type, x.detail])]
                : [],
              `neblua_historial_${mes}.csv`,
            ),
        },
        'Exportar CSV',
      ),
    ),
    delMes.length
      ? tabla(
          ['Fecha', 'Usuario', 'Acción', 'Detalle'],
          delMes.map((x) => [fechaHoraColombia(x.at) || x.at, x.by, x.type, x.detail]),
        )
      : h('p', { class: 'muted' }, 'Sin registros en el mes.'),
  );
}
