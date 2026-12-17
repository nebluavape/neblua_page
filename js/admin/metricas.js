// Presentación de las métricas del Resumen, sin DOM. Los datos y los permisos vienen del servidor.

export function textoVariacion(variacion) {
  if (variacion === null || variacion === undefined) return 'Sin ventas el mes anterior';
  return (variacion > 0 ? '+' : '') + String(variacion).replace('.', ',') + ' % frente al mes anterior';
}

/** Altura de cada barra (0–100) respecto al mejor día. */
export function barrasVentas(dias) {
  const lista = Array.isArray(dias) ? dias : [];
  const maximo = Math.max(0, ...lista.map((d) => d.total));
  return lista.map((d) => ({ ...d, altura: maximo ? Math.round((d.total / maximo) * 100) : 0 }));
}

export const proporcion = (parte, total) => (total > 0 ? Math.round((parte / total) * 100) : 0);
