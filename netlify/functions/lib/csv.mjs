// Parser CSV pequeño para la carga masiva de stock (sin dependencias).
// Separador `,` o `;` (el que más aparezca fuera de comillas en la primera línea con datos),
// campos entre comillas con "" como comilla escapada, BOM y CRLF tolerados, líneas vacías ignoradas.
// Devuelve [{ fila, campos }], donde `fila` es el número de línea del texto (desde 1).

function detectarSeparador(texto) {
  let comas = 0,
    puntoComa = 0,
    enComillas = false;
  for (const c of texto) {
    if (c === '"') enComillas = !enComillas;
    else if (!enComillas && (c === '\n' || c === '\r')) {
      if (comas || puntoComa) break;
    } else if (!enComillas && c === ',') comas++;
    else if (!enComillas && c === ';') puntoComa++;
  }
  return puntoComa > comas ? ';' : ',';
}

export function parsearCSV(entrada) {
  const texto = String(entrada ?? '').replace(/^\uFEFF/, '');
  const sep = detectarSeparador(texto);
  const filas = [];
  let campos = [],
    campo = '',
    enComillas = false,
    linea = 1,
    inicio = 1;
  const cerrarCampo = () => {
    campos.push(campo.trim());
    campo = '';
  };
  const cerrarFila = () => {
    cerrarCampo();
    if (campos.some((c) => c !== '')) filas.push({ fila: inicio, campos });
    campos = [];
  };
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (enComillas) {
      if (c === '"' && texto[i + 1] === '"') {
        campo += '"';
        i++;
      } else if (c === '"') enComillas = false;
      else {
        if (c === '\n') linea++;
        campo += c;
      }
    } else if (c === '"' && campo.trim() === '') {
      campo = '';
      enComillas = true;
    } else if (c === sep) cerrarCampo();
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && texto[i + 1] === '\n') i++;
      cerrarFila();
      linea++;
      inicio = linea;
    } else campo += c;
  }
  cerrarFila();
  return filas;
}
