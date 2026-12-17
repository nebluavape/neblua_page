// Validación de cliente del formulario de pedido, sin DOM. El servidor vuelve a validar todo.
import { normalizarCelular } from '../comun/formato.js';

const largo = (minimo, mensaje) => (valor) =>
  String(valor ?? '')
    .trim()
    .replace(/\s+/g, ' ').length >= minimo
    ? ''
    : mensaje;
const marcada = (mensaje) => (valor) => (valor === true ? '' : mensaje);

export const REGLAS_PEDIDO = Object.freeze({
  nombre: largo(3, 'Escribe tu nombre y apellido.'),
  celular: (valor) => (normalizarCelular(valor) ? '' : 'El celular debe tener 10 dígitos y empezar por 3.'),
  ciudad: largo(2, 'Escribe tu ciudad o municipio.'),
  direccion: largo(5, 'Escribe la dirección completa.'),
  adulto: marcada('Confirma que eres mayor de 18 años.'),
  privacidad: marcada('Autoriza el tratamiento de tus datos para continuar.'),
});

/** Mensaje de error del campo, o '' si es válido o no tiene regla. */
export const errorCampo = (nombre, valor) => REGLAS_PEDIDO[nombre]?.(valor) ?? '';
