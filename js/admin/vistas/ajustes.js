// Ajustes (principal, ADR-009).
import { get, post } from '../api.js';
import { aviso, campo, conBoton, h, poner } from '../dom.js';
import { ajustesDesdeFormulario, MARCADORES, valoresAjustes } from '../logica.js';

export async function render(c, ctx) {
  const d = await get('settings');
  const v = valoresAjustes(d.settings);
  const entrada = (name, attrs = {}) => h('input', { name, value: v[name], ...attrs });
  const f = h(
    'form',
    { class: 'form-grid', novalidate: true },
    h('h3', { class: 'wide' }, 'WhatsApp de la tienda'),
    campo(
      'Número (con indicativo, solo dígitos)',
      entrada('whatsapp', { inputmode: 'numeric', placeholder: '573000000000', autocomplete: 'off' }),
    ),
    h('h3', { class: 'wide' }, 'Nequi'),
    campo('Llave Nequi', entrada('nequiLlave', { maxlength: 90, autocomplete: 'off' })),
    campo('Titular Nequi', entrada('nequiTitular', { maxlength: 90, autocomplete: 'off' })),
    h('h3', { class: 'wide' }, 'Bre-B'),
    campo('Llave Bre-B', entrada('brebLlave', { maxlength: 90, autocomplete: 'off' })),
    campo('Titular Bre-B', entrada('brebTitular', { maxlength: 90, autocomplete: 'off' })),
    h('h3', { class: 'wide' }, 'Datos del vendedor'),
    campo('Nombre o razón social', entrada('vendedorNombre', { maxlength: 120, autocomplete: 'off' })),
    campo('NIT o cédula', entrada('vendedorIdentificacion', { maxlength: 30, autocomplete: 'off' })),
    campo('Dirección comercial', entrada('vendedorDireccion', { maxlength: 160, autocomplete: 'off' })),
    campo(
      'Correo para peticiones, quejas y reclamos',
      entrada('vendedorCorreo', { type: 'email', maxlength: 120, autocomplete: 'off' }),
    ),
    h('h3', { class: 'wide' }, 'Pedidos'),
    campo(
      'Horas para pagar antes de expirar (1–168)',
      entrada('horasExpiracion', { type: 'number', min: 1, max: 168, inputmode: 'numeric' }),
    ),
    campo(
      'Máximo de unidades por pedido (5–200)',
      entrada('maxUnidadesPorPedido', { type: 'number', min: 5, max: 200, inputmode: 'numeric' }),
    ),
    campo(
      'Aviso si las unidades reservadas superan (1–10000)',
      entrada('umbralReservas', { type: 'number', min: 1, max: 10000, inputmode: 'numeric' }),
    ),
    campo('Mensaje de envío', entrada('mensajeEnvio', { maxlength: 220 }), 'field wide'),
    h('h3', { class: 'wide' }, 'Plantillas de WhatsApp'),
    campo(
      h(
        'span',
        {},
        'Datos de pago',
        h('small', { class: 'marcadores' }, 'Marcadores: ' + MARCADORES.datosPago.join(' ')),
      ),
      h('textarea', { name: 'datosPago', rows: 5, maxlength: 1000, value: v.datosPago }),
      'field wide',
    ),
    campo(
      h('span', {}, 'Despacho', h('small', { class: 'marcadores' }, 'Marcadores: ' + MARCADORES.despacho.join(' '))),
      h('textarea', { name: 'despacho', rows: 3, maxlength: 1000, value: v.despacho }),
      'field wide',
    ),
    h('div', { class: 'actions wide' }, h('button', { class: 'primary', type: 'submit' }, 'Guardar ajustes')),
  );
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    conBoton(e.submitter, async () => {
      const settings = ajustesDesdeFormulario(Object.fromEntries(new FormData(f)));
      await post('settings', { settings });
      aviso('Ajustes guardados.');
      await ctx.recargar();
    });
  });

  const usuarios = (d.rolesConfigured || []).map((u) => `${u.username} (${u.role})`).join(', ');
  poner(
    c,
    h('h2', {}, 'Ajustes'),
    f,
    h(
      'p',
      { class: 'notice' },
      'Usuarios configurados: ',
      h('strong', {}, usuarios || 'Solo principal'),
      '. Para agregar o revocar usuarios, modifica NEBLUA_USERS_JSON en las variables privadas de Netlify.',
    ),
  );
}
