// Celular colombiano: 10 dígitos que empiezan por 3. Acepta espacios, guiones, paréntesis
// y el prefijo +57 o 57. Devuelve los 10 dígitos o null.
export function normalizarCelular(texto) {
  const s = String(texto ?? '').trim();
  if (!s || s.length > 30 || !/^\+?[\d\s()-]+$/.test(s)) return null;
  let d = s.replace(/\D/g, '');
  if (s.startsWith('+') && !d.startsWith('57')) return null;
  if (d.length === 12 && d.startsWith('57')) d = d.slice(2);
  return /^3\d{9}$/.test(d) ? d : null;
}
