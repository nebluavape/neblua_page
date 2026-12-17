// Lógica pura del panel (sin DOM): indicador de configuración y nombres de producto.
import { nombreProducto } from '../comun/formato.js';

// Nombre visible de un producto o ítem: "DEATH ROW 5000", no "DEATH ROW Death Row 5000".
export const nombreItem = (marca, modelo) => nombreProducto(marca, modelo).completo;

const NOMBRES_CRITICOS = {
  turnstile: 'Turnstile',
  whatsapp: 'WhatsApp',
  pagos: 'llaves de pago',
  stock: 'stock',
  vendedor: 'datos del vendedor',
};

// Aviso no bloqueante del Resumen: texto, o '' si todos los productos publicados tienen la ficha completa.
export function avisoFichaTecnica(n) {
  const k = Number(n) || 0;
  if (k < 1) return '';
  return k === 1
    ? '1 producto publicado sin ficha técnica completa'
    : k + ' productos publicados sin ficha técnica completa';
}

// Convierte la respuesta de ops?view=configStatus en filas para el Resumen.
// Solo lee booleanos y conteos: nunca copia valores recibidos a la salida.
// Devuelve null si la respuesta no tiene la forma esperada.
export function estadoConfiguracion(datos) {
  if (!datos || typeof datos !== 'object') return null;
  const { turnstile, whatsapp, pagos, stock, vendedor } = datos;
  if (![turnstile, whatsapp, pagos, stock].some((x) => x && typeof x === 'object')) return null;

  const pub = turnstile?.siteKey === true,
    sec = turnstile?.secret === true;
  const nequi = pagos?.nequi === true,
    breb = pagos?.breb === true;
  const sabores = Number(stock?.sabores) || 0,
    conStock = Number(stock?.conStock) || 0;
  const origen = { ajustes: 'Número tomado de Ajustes', variable: 'Número de la variable por defecto' };

  const filas = [
    {
      clave: 'turnstile',
      nombre: 'Turnstile',
      ok: pub && sec,
      detalle:
        pub && sec
          ? 'Llave pública y secreta configuradas'
          : pub
            ? 'Falta la llave secreta'
            : sec
              ? 'Falta la llave pública'
              : 'Faltan ambas llaves',
    },
    {
      clave: 'whatsapp',
      nombre: 'WhatsApp',
      ok: whatsapp?.configurado === true,
      detalle:
        whatsapp?.configurado === true ? origen[whatsapp.origen] || 'Número configurado' : 'Sin número configurado',
    },
    {
      clave: 'pagos',
      nombre: 'Llaves de pago',
      ok: nequi || breb,
      detalle:
        nequi && breb ? 'Nequi y Bre-B' : nequi ? 'Solo Nequi' : breb ? 'Solo Bre-B' : 'Ninguna llave configurada',
    },
    {
      clave: 'stock',
      nombre: 'Stock',
      ok: conStock > 0,
      detalle: conStock + ' de ' + sabores + ' sabores con stock',
    },
  ];
  // Solo si el servidor lo informa (respuestas antiguas no lo traen).
  if (vendedor && typeof vendedor === 'object')
    filas.push({
      clave: 'vendedor',
      nombre: 'Datos del vendedor',
      ok: vendedor.completo === true,
      detalle:
        vendedor.completo === true
          ? 'Nombre, identificación y correo de PQR cargados'
          : 'Faltan nombre, identificación o correo',
    });

  const claves = Array.isArray(datos.criticos)
    ? datos.criticos.filter((c) => typeof c === 'string')
    : filas.filter((f) => !f.ok).map((f) => f.clave);
  return { filas, criticos: claves.map((c) => NOMBRES_CRITICOS[c] || c) };
}

// Tarjetas del Resumen a partir de ops?view=dashboard (estados de la ADR-006).
// Un dato ausente se muestra como "—"; el encargado no ve "Pendientes de pago".
export function tarjetasResumen(summary, rol) {
  const s = summary && typeof summary === 'object' ? summary : {},
    e = s.porEstado && typeof s.porEstado === 'object' ? s.porEstado : {};
  const valor = (v) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : '—');
  return [
    rol === 'encargado' ? null : ['Pendientes de pago', e.pendiente_pago],
    ['Pago confirmado', e.pago_confirmado],
    ['Enviados', e.enviado],
    ['Entregados', e.entregado],
    ['Expirados', e.expirado],
    ['Enviados sin guía', s.sinGuia],
    ['Sabores agotados', s.outOfStock],
    ['Inventario bajo', s.lowStock],
  ]
    .filter(Boolean)
    .map(([etiqueta, v]) => ({ etiqueta, valor: valor(v) }));
}
