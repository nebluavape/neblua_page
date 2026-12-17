// Ajustes (principal, ADR-009) y migración V25 → v31 con prueba (dryRun) obligatoria antes de ejecutar.
import { get, post } from '../api.js';
import { aviso, campo, conBoton, h, poner } from '../dom.js';
import { ajustesDesdeFormulario, MARCADORES, nombreLinea, valoresAjustes } from '../logica.js';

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
    migracion(),
  );
}

// ---------- Migración V25 ----------

function migracion() {
  const resultado = h('div', { 'aria-live': 'polite' });
  const ejecutar = h('button', { class: 'danger', type: 'button', disabled: true }, 'Ejecutar migración');
  const probar = h('button', { class: 'ghost', type: 'button' }, 'Probar (dryRun)');
  probar.addEventListener('click', () =>
    conBoton(probar, async () => {
      const d = await post('migrateV25', { dryRun: true });
      const m = d.migracion || {};
      pintarResultado(resultado, m, 'Resultado de la prueba (no se escribió nada)');
      // Ya migrada o sin datos V25: ejecutar no haría nada.
      ejecutar.disabled = !!m.yaMigrado || m.hayDatosV25 === false;
    }),
  );
  ejecutar.addEventListener('click', () => {
    if (!confirm('¿Ejecutar la migración V25 → v31? Copia pedidos, inventario y ajustes sin borrar los datos de V25.'))
      return;
    conBoton(ejecutar, async () => {
      const d = await post('migrateV25', { dryRun: false });
      pintarResultado(resultado, d.migracion, 'Migración ejecutada');
      ejecutar.disabled = true;
      aviso('Migración ejecutada.');
    });
  });
  return h(
    'section',
    { class: 'migracion' },
    h('h3', { class: 'separado' }, 'Migración V25 → v31'),
    h(
      'p',
      { class: 'muted' },
      'Aditiva: nunca modifica ni borra los datos de V25. Primero prueba y revisa el resultado; luego ejecuta.',
    ),
    h('div', { class: 'actions' }, probar, ejecutar),
    resultado,
  );
}

function pintarResultado(caja, m = {}, titulo) {
  const linea = (k, v) =>
    v === undefined
      ? null
      : h('li', {}, h('strong', {}, k + ': '), typeof v === 'object' ? JSON.stringify(v) : String(v));
  const fotos = Array.isArray(m.fotosBase64) ? m.fotosBase64 : [];
  poner(
    caja,
    h('p', { class: 'notice' }, titulo),
    h(
      'ul',
      { class: 'resultado' },
      linea('Pedidos a migrar', m.pedidos),
      linea('Por estado', m.porEstado),
      linea('Omitidos', Array.isArray(m.omitidos) ? m.omitidos.length : m.omitidos),
      linea('Sabores de inventario', m.inventario?.sabores),
      linea('Ajustes en V25', m.ajustes),
      linea('Hay datos V25', m.hayDatosV25 === undefined ? undefined : m.hayDatosV25 ? 'sí' : 'no'),
      linea('Ya migrado antes', m.yaMigrado === undefined ? undefined : m.yaMigrado ? 'sí' : 'no'),
      linea('Creados', m.creados),
      linea('Existentes', m.existentes),
      linea('Inventario copiado', m.inventarioCopiado),
      linea('Ajustes copiados', m.ajustesCopiados),
    ),
    fotos.length
      ? h(
          'details',
          {},
          h('summary', {}, `Productos con foto en base64 para volver a subir (${fotos.length})`),
          h(
            'ul',
            {},
            fotos.map((x) =>
              h(
                'li',
                {},
                `${nombreLinea(x.marca, x.modelo)} (${x.catalogo === 'cards' ? 'Compra 5+' : 'catálogo'}): ${(x.campos || []).join(', ')}`,
              ),
            ),
          ),
        )
      : null,
  );
}
