// Helpers de formato compartidos por la tienda, el panel y los tests de Node.
// Sin dependencias y sin DOM.

const limpio = (v) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');

// Nombre de un producto sin repetir la marca cuando el modelo ya la incluye.
// Devuelve { marca, modelo, completo }; marca queda vacía si el modelo ya la contiene.
export function nombreProducto(marca, modelo) {
  const b = limpio(marca),
    m = limpio(modelo);
  if (!b || !m) return { marca: b, modelo: m, completo: b || m };
  const bajo = m.toLocaleLowerCase('es'),
    prefijo = b.toLocaleLowerCase('es');
  if (bajo.startsWith(prefijo)) {
    const resto = m.slice(b.length);
    // "Death Row 5000": la marca va seguida de un espacio; se quita del modelo.
    if (/^\s+\S/.test(resto)) {
      const sinMarca = resto.trim();
      return { marca: b, modelo: sinMarca, completo: b + ' ' + sinMarca };
    }
    // "Snoopysmoke 15K" o un modelo igual a la marca: se usa solo el modelo.
    return { marca: '', modelo: m, completo: m };
  }
  return { marca: b, modelo: m, completo: b + ' ' + m };
}

// Puffs en formato corto: 17000 o "17.000 puffs" → "17K"; 1500 → "1,5K"; 800 → "800"; no interpretable → "".
export function puffsCorto(valor) {
  let n;
  if (typeof valor === 'number') n = valor;
  else if (typeof valor === 'string') {
    const m = /^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d+))?\s*(k)?(?:\s*puffs?)?$/i.exec(valor.trim());
    if (!m) return '';
    n = Number(m[1].replace(/\./g, '') + (m[2] ? '.' + m[2] : ''));
    if (m[3]) n *= 1000;
  } else return '';
  if (!Number.isFinite(n) || n < 0) return '';
  if (n < 1000) return String(Math.round(n));
  const miles = Math.round(n / 100) / 10;
  return String(miles).replace('.', ',') + 'K';
}

// Texto visible de los puffs: "5K puffs"; si no se puede interpretar, el texto original.
export function puffsTexto(valor) {
  const corto = puffsCorto(valor);
  return corto ? corto + ' puffs' : limpio(valor);
}

// Celular colombiano normalizado a 10 dígitos (empieza por 3). Acepta espacios, guiones y prefijo +57 o 57.
// Si no es válido devuelve ''.
export function normalizarCelular(valor) {
  if (typeof valor !== 'string') return '';
  const m = /^(?:\+?57)?(3\d{9})$/.exec(valor.replace(/[\s-]/g, ''));
  return m ? m[1] : '';
}

const FECHA_CO = new Intl.DateTimeFormat('es-CO', {
  timeZone: 'America/Bogota',
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  hour: 'numeric',
  minute: '2-digit',
});

// Fecha y hora en Colombia: "martes, 27 de octubre, 3:05 p. m.". No interpretable → ''.
export function fechaHoraColombia(valor) {
  if (typeof valor !== 'string' && typeof valor !== 'number') return '';
  const fecha = new Date(valor);
  if (valor === '' || Number.isNaN(fecha.getTime())) return '';
  return FECHA_CO.format(fecha).replace(/\s/g, ' ');
}

// Slug de la ruta /producto/<slug>: nombre visible (sin repetir la marca), minúsculas, sin tildes y en kebab.
// "LOST MARY" + "MO5000" → "lost-mary-mo5000"; "SNOOPY" + "Snoopysmoke 15K" → "snoopysmoke-15k".
export function slugProducto(marca, modelo) {
  return nombreProducto(marca, modelo)
    .completo.normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
