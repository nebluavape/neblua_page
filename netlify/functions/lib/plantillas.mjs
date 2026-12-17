// Mensajes de WhatsApp del panel hacia el cliente, rellenados en el servidor con las plantillas
// de Ajustes. Funciones puras: el panel solo arma el enlace wa.me con { celular, texto }.
import { normalizarCelular } from './celular.mjs';

const NO_CONFIGURADA = '(no configurada)';

// $44.000 (separador de miles con punto, sin decimales). No depende del ICU de Node.
export function formatoCOP(n) {
  const v = Math.round(Number(n) || 0);
  return (v < 0 ? '-$' : '$') + String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

// Reemplaza {clave} por su valor; las claves desconocidas quedan tal cual.
export function rellenarPlantilla(plantilla, valores) {
  return String(plantilla ?? '').replace(/\{(\w+)\}/g, (marca, clave) =>
    Object.hasOwn(valores, clave) ? String(valores[clave]) : marca,
  );
}

const oVacio = (v) => String(v ?? '').trim() || NO_CONFIGURADA;

// { datosPago?, despacho? } para la vista del pedido según su estado y el rol.
// datosPago: solo principal/respaldo y solo en pendiente_pago (el encargado nunca recibe totales ni llaves).
// despacho: todos los roles, solo en enviado.
export function mensajesPedido(pedido, ajustes, rol) {
  const out = {};
  const celular10 = normalizarCelular(pedido?.cliente?.celular);
  if (!celular10) return out;
  const celular = '57' + celular10;
  const plantillas = ajustes?.plantillas || {};
  if (pedido.estado === 'pendiente_pago' && (rol === 'principal' || rol === 'respaldo')) {
    const titular = String(ajustes?.nequi?.titular || '').trim() || ajustes?.breb?.titular;
    out.datosPago = {
      celular,
      texto: rellenarPlantilla(plantillas.datosPago, {
        numero: pedido.numero,
        total: formatoCOP(pedido.total),
        nequi: oVacio(ajustes?.nequi?.llave),
        breb: oVacio(ajustes?.breb?.llave),
        titular: oVacio(titular),
      }),
    };
  }
  if (pedido.estado === 'enviado')
    out.despacho = {
      celular,
      texto: rellenarPlantilla(plantillas.despacho, {
        numero: pedido.numero,
        transportadora: pedido.envio?.transportadora || '',
        guia: pedido.envio?.guia || '',
      }),
    };
  return out;
}
