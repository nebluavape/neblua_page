// Lógica pura de los filtros del catálogo (/catalogo): marca, rango de puffs y búsqueda. Sin DOM, para probarla en Node.

/** Minúsculas, sin tildes y sin espacios sobrantes: "  Piña COLADA " → "pina colada". */
export function normalizar(texto) {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLocaleLowerCase('es')
    .trim();
}

/** Número de puffs de "5.000 puffs", "15K" o 8000; null si no se puede interpretar. */
export function puffsNumero(valor) {
  if (typeof valor === 'number') return Number.isFinite(valor) && valor >= 0 ? valor : null;
  if (typeof valor !== 'string') return null;
  const m = /^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d+))?\s*(k)?(?:\s*puffs?)?$/i.exec(valor.trim());
  if (!m) return null;
  const n = Number(m[1].replace(/\./g, '') + (m[2] ? '.' + m[2] : '')) * (m[3] ? 1000 : 1);
  return Number.isFinite(n) ? n : null;
}

/** Rango de puffs: 'bajo' (≤ 8.000), 'medio' (8.001–20.000) o 'alto' (> 20.000); null si no hay número. */
export function rangoPuffs(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return null;
  if (n <= 8000) return 'bajo';
  return n <= 20000 ? 'medio' : 'alto';
}

export const RANGOS_PUFFS = Object.freeze([
  { id: 'bajo', texto: 'Hasta 8.000' },
  { id: 'medio', texto: '8.001 a 20.000' },
  { id: 'alto', texto: 'Más de 20.000' },
]);

/** Marcas sin repetir, en orden de aparición. */
export function marcasDe(productos) {
  return [...new Set((productos ?? []).map((p) => p.brand))];
}

/**
 * Productos que cumplen los tres filtros (todos opcionales). `marca` es exacta; `puffs` es 'bajo' | 'medio' | 'alto'
 * (otro valor no filtra); `q` busca en marca, modelo y sabores, sin tildes ni mayúsculas, y exige todas sus palabras.
 */
export function filtrarCatalogo(productos, { marca = '', puffs = '', q = '' } = {}) {
  const marcaN = normalizar(marca);
  const rango = RANGOS_PUFFS.some((r) => r.id === puffs) ? puffs : '';
  const palabras = normalizar(q).split(/\s+/).filter(Boolean);
  return (productos ?? []).filter((p) => {
    if (marcaN && normalizar(p.brand) !== marcaN) return false;
    if (rango && rangoPuffs(puffsNumero(p.puffs)) !== rango) return false;
    if (!palabras.length) return true;
    const texto = normalizar([p.brand, p.model, ...(p.flavors ?? [])].join(' '));
    return palabras.every((palabra) => texto.includes(palabra));
  });
}
