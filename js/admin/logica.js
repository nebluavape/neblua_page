// Lógica pura del panel (sin DOM): CSV seguro, filtros, botones por acciones, vista previa de stock,
// compresión de fotos (parte calculable) y relleno/validación de formularios. Testeable con node:test.
import { nombreProducto, puffsTexto } from '../comun/formato.js';

export const ESTADOS = {
  pendiente_pago: 'Pendiente de pago',
  pago_confirmado: 'Pago confirmado',
  enviado: 'Enviado',
  entregado: 'Entregado',
  cancelado: 'Cancelado',
  expirado: 'Expirado',
};

const PESTANAS = [
  ['resumen', 'Resumen', ['principal', 'respaldo', 'encargado']],
  ['pedidos', 'Pedidos', ['principal', 'respaldo', 'encargado']],
  ['productos', 'Productos', ['principal']],
  ['stock', 'Stock', ['principal', 'respaldo', 'encargado']],
  ['precios', 'Precios', ['principal']],
  ['gastos', 'Gastos', ['principal', 'respaldo']],
  ['reportes', 'Reportes', ['principal']],
  ['historial', 'Historial', ['principal']],
  ['ajustes', 'Ajustes', ['principal']],
];

// Pestañas visibles para el rol. La seguridad real está en el servidor: esto solo oculta.
export function pestanasPorRol(rol) {
  return PESTANAS.filter((p) => p[2].includes(rol)).map(([id, etiqueta]) => ({ id, etiqueta }));
}

// Mes actual en hora de Colombia (UTC−5, sin horario de verano): 'AAAA-MM'.
export function mesColombia(ahora = new Date()) {
  return new Date(ahora.getTime() - 5 * 3600 * 1000).toISOString().slice(0, 7);
}

export const nombreLinea = (marca, modelo) => nombreProducto(marca, modelo).completo;

// ---------- CSV ----------

// Celda CSV entre comillas, protegida contra inyección de fórmulas: un texto que empieza por
// = + - @, tabulador o retorno de carro lleva un apóstrofo delante. Los números finitos van tal cual.
export function celdaCsv(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  let s = v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replaceAll('"', '""') + '"';
}

// Matriz de filas → texto CSV (separador coma, fin de línea CRLF).
export function aCsv(filas) {
  return filas.map((f) => f.map(celdaCsv).join(',')).join('\r\n');
}

// ---------- Pedidos ----------

// Filtro local por estado y por código (NV-…). `estado` vacío o 'todos' = todos.
export function filtrarPedidos(pedidos, { estado = '', q = '' } = {}) {
  const codigo = String(q || '')
    .trim()
    .toUpperCase();
  return (Array.isArray(pedidos) ? pedidos : []).filter(
    (p) =>
      p &&
      (!estado || estado === 'todos' || p.estado === estado) &&
      (!codigo || String(p.numero || '').includes(codigo)),
  );
}

const valido = (m) => m && typeof m === 'object' && /^\d{8,15}$/.test(String(m.celular || '')) && m.texto;

// Botones del detalle según `acciones` (transiciones permitidas por el servidor para este rol)
// y `mensajes` (wa.me ya rellenados). Sin `acciones` no hay botones de estado.
export function botonesPedido({ acciones, mensajes } = {}) {
  const a = Array.isArray(acciones) ? acciones : [],
    m = mensajes && typeof mensajes === 'object' ? mensajes : {};
  return [
    valido(m.datosPago) && { id: 'datosPago', etiqueta: 'Enviar datos de pago', clase: 'primary', wa: m.datosPago },
    a.includes('pago_confirmado') && { id: 'pago_confirmado', etiqueta: 'Confirmar pago', clase: 'primary' },
    a.includes('enviado') && { id: 'enviado', etiqueta: 'Marcar enviado', clase: 'primary' },
    valido(m.despacho) && { id: 'despacho', etiqueta: 'Avisar despacho por WhatsApp', clase: 'ghost', wa: m.despacho },
    a.includes('entregado') && { id: 'entregado', etiqueta: 'Marcar entregado', clase: 'primary' },
    a.includes('cancelado') && { id: 'cancelado', etiqueta: 'Cancelar y liberar stock', clase: 'danger' },
  ].filter(Boolean);
}

// ---------- Stock ----------

export const MAX_FILAS_STOCK = 500;

// Separa una línea CSV respetando comillas ("Uva, menta" es un solo campo; "" es una comilla).
function separarLinea(linea, sep) {
  const campos = [];
  let actual = '',
    comillas = false;
  for (let i = 0; i < linea.length; i++) {
    const c = linea[i];
    if (comillas) {
      if (c === '"' && linea[i + 1] === '"') {
        actual += '"';
        i++;
      } else if (c === '"') comillas = false;
      else actual += c;
    } else if (c === '"') comillas = true;
    else if (c === sep) {
      campos.push(actual);
      actual = '';
    } else actual += c;
  }
  campos.push(actual);
  return campos.map((x) => x.trim());
}

// Vista previa del CSV `id,sabor,cantidad` (encabezado opcional; separador , o ;).
// `fila` es el número de línea del texto pegado. El servidor vuelve a validar todo.
export function parsearCsvStock(texto) {
  const lineas = String(texto ?? '').split(/\r?\n/);
  const primera = lineas.find((l) => l.trim()) || '';
  const sep = primera.split(';').length > primera.split(',').length ? ';' : ',';
  const filas = [],
    errores = [];
  lineas.forEach((linea, i) => {
    if (!linea.trim()) return;
    const fila = i + 1,
      [id = '', sabor = '', cantidad = '', ...resto] = separarLinea(linea, sep);
    if (!filas.length && !errores.length && /^id$/i.test(id) && /^cantidad$/i.test(cantidad)) return;
    if (resto.some(Boolean)) return errores.push({ fila, error: 'Sobran columnas (usa id,sabor,cantidad).' });
    if (!/^[a-z0-9_-]{1,48}$/.test(id)) return errores.push({ fila, error: 'ID inválido.' });
    if (!sabor) return errores.push({ fila, error: 'Falta el sabor.' });
    const n = Number(cantidad);
    if (cantidad === '' || !Number.isSafeInteger(n) || n < 0 || n > 100000)
      return errores.push({ fila, error: 'Cantidad inválida (entero de 0 a 100000).' });
    filas.push({ fila, id, sabor, cantidad: n });
  });
  if (filas.length + errores.length > MAX_FILAS_STOCK)
    errores.unshift({ fila: 0, error: `Máximo ${MAX_FILAS_STOCK} filas por carga.` });
  return { filas, errores };
}

// Formulario por producto: un campo por sabor. Los campos vacíos no se envían.
export function filasDesdeFormulario(id, valores) {
  const filas = [],
    errores = [];
  for (const [sabor, v] of Object.entries(valores || {})) {
    const s = String(v ?? '').trim();
    if (!s) continue;
    const n = Number(s);
    if (!Number.isSafeInteger(n) || n < 0 || n > 100000) errores.push({ sabor, error: 'Cantidad inválida.' });
    else filas.push({ id, sabor, cantidad: n });
  }
  return { filas, errores };
}

// Una fila por clave de stock [id, sabor] (los dos catálogos comparten stock). Ordenadas por nombre.
export function filasStock(productos, stock = {}) {
  const mapa = new Map();
  for (const p of Array.isArray(productos) ? productos : [])
    for (const sabor of p?.flavors || []) {
      const key = JSON.stringify([p.id, sabor]);
      if (mapa.has(key)) continue;
      const nombre = nombreLinea(p.brand, p.model) + (p.puffs ? ' · ' + puffsTexto(p.puffs) : '');
      mapa.set(key, { key, id: p.id, sabor, nombre, disponible: cantidadStock(stock, key) });
    }
  // Claves con stock que no están en la lista (por ejemplo, productos ocultos para quien no es principal).
  for (const key of Object.keys(stock || {}))
    if (!mapa.has(key)) {
      let id = key,
        sabor = '';
      try {
        [id, sabor] = JSON.parse(key);
      } catch {}
      mapa.set(key, { key, id, sabor, nombre: String(id), disponible: cantidadStock(stock, key) });
    }
  return [...mapa.values()].sort(
    (a, b) => a.nombre.localeCompare(b.nombre, 'es') || a.sabor.localeCompare(b.sabor, 'es'),
  );
}
const cantidadStock = (stock, key) => (Number.isSafeInteger(stock?.[key]) && stock[key] > 0 ? stock[key] : 0);

// ---------- Fotos ----------

export const LIMITE_FOTO = 400_000; // bytes; el servidor rechaza data URLs de más de 550 000 caracteres
const CALIDADES = [0.86, 0.78, 0.7, 0.62, 0.54, 0.46];
const LADO_INICIAL = 1200,
  LADO_MINIMO = 320;

// Tamaño de salida conservando la proporción; nunca agranda.
export function dimensionesCompresion(ancho, alto, maxLado = LADO_INICIAL) {
  const a = Math.max(1, Math.round(Number(ancho) || 1)),
    h = Math.max(1, Math.round(Number(alto) || 1));
  const f = Math.min(1, maxLado / Math.max(a, h));
  return { ancho: Math.max(1, Math.round(a * f)), alto: Math.max(1, Math.round(h * f)) };
}

// Secuencia de intentos: baja la calidad y, si no alcanza, reduce el lado máximo un 20 %.
// Devuelve null cuando ya no hay más intentos razonables.
export function siguienteIntento(intento) {
  if (!intento) return { lado: LADO_INICIAL, calidad: CALIDADES[0] };
  const i = CALIDADES.indexOf(intento.calidad);
  if (i >= 0 && i < CALIDADES.length - 1) return { lado: intento.lado, calidad: CALIDADES[i + 1] };
  const lado = Math.round(intento.lado * 0.8);
  return lado < LADO_MINIMO ? null : { lado, calidad: CALIDADES[1] };
}

// Bytes reales de un data URL en base64.
export function bytesDataUrl(dataUrl) {
  const s = String(dataUrl || ''),
    b64 = s.slice(s.indexOf(',') + 1),
    relleno = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((b64.length * 3) / 4) - relleno);
}

// ---------- Productos ----------

export const ESTADOS_PRODUCTO = {
  publicado: 'Publicado',
  agotado: 'Agotado',
  oculto: 'Oculto',
  archivado: 'Archivado',
};

// Ficha técnica (Res. SIC 30838): claves, etiquetas del formulario y helpers puros.
export const CAMPOS_FICHA = [
  ['bateria', 'Batería (tipo y capacidad)'],
  ['potencia', 'Potencia'],
  ['vidaUtil', 'Vida útil'],
  ['recargable', 'Recargable (sí o no)'],
  ['accesorios', 'Accesorios'],
];

// Valores planos del formulario (ficha_bateria…) → objeto `ficha` solo con campos llenos, o null.
export function fichaDesdeFormulario(v = {}) {
  const ficha = {};
  for (const [k] of CAMPOS_FICHA) {
    const t = String(v['ficha_' + k] ?? '')
      .trim()
      .slice(0, 200);
    if (t) ficha[k] = t;
  }
  return Object.keys(ficha).length ? ficha : null;
}

// Cuántos productos publicados (de ambos catálogos) no tienen los cinco campos de la ficha llenos.
export function productosSinFichaCompleta(catalogos = {}) {
  const listas = [catalogos.catalog, catalogos.cards].filter(Array.isArray);
  let n = 0;
  for (const p of listas.flat())
    if (p && (p.status || (p.visible === false ? 'oculto' : 'publicado')) === 'publicado')
      if (!CAMPOS_FICHA.every(([k]) => typeof p.ficha?.[k] === 'string' && p.ficha[k].trim())) n++;
  return n;
}

// Valores del formulario → producto validado. `base` conserva los campos que el formulario no edita.
export function productoDesdeFormulario(v, base = {}) {
  const t = (x) => String(x ?? '').trim();
  const id = t(v.id),
    brand = t(v.brand),
    model = t(v.model);
  const flavors = [
    ...new Set(
      t(v.flavors)
        .split(/\r?\n/)
        .map((x) => x.trim())
        .filter(Boolean),
    ),
  ];
  if (!/^[a-z0-9_-]{1,48}$/.test(id)) throw Error('ID inválido: minúsculas, números, guion o guion bajo.');
  if (!brand || !model) throw Error('Completa marca y referencia.');
  if (!flavors.length) throw Error('Agrega al menos un sabor.');
  const price = Number(v.price),
    cost = Number(t(v.cost) || 0),
    order = Number(t(v.order) || 0);
  if (!Number.isSafeInteger(price) || price < 1) throw Error('Precio inválido.');
  if (!Number.isSafeInteger(cost) || cost < 0) throw Error('Costo inválido.');
  if (!Number.isSafeInteger(order) || order < 0 || order > 9999) throw Error('Orden inválido (0 a 9999).');
  const status = ESTADOS_PRODUCTO[v.status] ? v.status : 'publicado';
  const resto = { ...base };
  delete resto.ficha;
  const ficha = fichaDesdeFormulario(v);
  return {
    ...resto,
    id,
    brand,
    model,
    puffs: t(v.puffs),
    description: t(v.description),
    ...(ficha && { ficha }),
    price,
    cost,
    status,
    order,
    flavors,
    photo: v.photo ?? base.photo ?? '',
    photoBox: v.photoBox ?? base.photoBox ?? '',
  };
}

// Mueve un producto una posición (delta −1 o +1) y renumera el orden 1..n.
export function moverProducto(lista, id, delta) {
  const orden = [...(lista || [])].sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
  const i = orden.findIndex((p) => p.id === id),
    j = i + delta;
  if (i >= 0 && j >= 0 && j < orden.length) [orden[i], orden[j]] = [orden[j], orden[i]];
  return orden.map((p, k) => ({ ...p, order: k + 1 }));
}

// ---------- Ajustes ----------

// Ajustes del servidor → valores planos del formulario.
export function valoresAjustes(s = {}) {
  const x = s && typeof s === 'object' ? s : {};
  return {
    whatsapp: x.whatsapp || '',
    nequiLlave: x.nequi?.llave || '',
    nequiTitular: x.nequi?.titular || '',
    brebLlave: x.breb?.llave || '',
    brebTitular: x.breb?.titular || '',
    vendedorNombre: x.vendedor?.nombre || '',
    vendedorIdentificacion: x.vendedor?.identificacion || '',
    vendedorDireccion: x.vendedor?.direccion || '',
    vendedorCorreo: x.vendedor?.correo || '',
    horasExpiracion: x.horasExpiracion ?? 24,
    maxUnidadesPorPedido: x.maxUnidadesPorPedido ?? 30,
    umbralReservas: x.umbralReservas ?? 50,
    mensajeEnvio: x.mensajeEnvio || '',
    datosPago: x.plantillas?.datosPago || '',
    despacho: x.plantillas?.despacho || '',
  };
}

const entero = (v, min, max, campo) => {
  const n = Number(String(v ?? '').trim());
  if (String(v ?? '').trim() === '' || !Number.isSafeInteger(n) || n < min || n > max)
    throw Error(`${campo}: entero entre ${min} y ${max}.`);
  return n;
};

// Valores planos del formulario → payload de `action:'settings'`. Lanza Error con el campo inválido.
export function ajustesDesdeFormulario(v) {
  const t = (x) => String(x ?? '').trim();
  const whatsapp = t(v.whatsapp).replace(/[\s-]/g, '').replace(/^\+/, '');
  if (whatsapp && !/^\d{10,15}$/.test(whatsapp)) throw Error('WhatsApp: solo dígitos (10 a 15).');
  return {
    whatsapp,
    nequi: { llave: t(v.nequiLlave), titular: t(v.nequiTitular) },
    breb: { llave: t(v.brebLlave), titular: t(v.brebTitular) },
    vendedor: {
      nombre: t(v.vendedorNombre),
      identificacion: t(v.vendedorIdentificacion),
      direccion: t(v.vendedorDireccion),
      correo: t(v.vendedorCorreo),
    },
    horasExpiracion: entero(v.horasExpiracion, 1, 168, 'Horas de expiración'),
    maxUnidadesPorPedido: entero(v.maxUnidadesPorPedido, 5, 200, 'Máximo de unidades por pedido'),
    umbralReservas: entero(v.umbralReservas, 1, 10000, 'Umbral de reservas'),
    mensajeEnvio: t(v.mensajeEnvio),
    plantillas: { datosPago: t(v.datosPago), despacho: t(v.despacho) },
  };
}

export const MARCADORES = {
  datosPago: ['{numero}', '{total}', '{nequi}', '{breb}', '{titular}'],
  despacho: ['{numero}', '{transportadora}', '{guia}'],
};

// ---------- Reportes ----------

// Tarjetas del reporte v31. Costos, utilidad y margen solo si el servidor los envía (principal).
// Devuelve null si el reporte no tiene la forma v31.
export function tarjetasReporte(r) {
  if (!r || typeof r !== 'object' || !r.ventas || typeof r.ventas !== 'object') return null;
  const v = r.ventas,
    p = r.pendientes || {};
  const out = [
    { etiqueta: 'Ventas Nequi', valor: v.nequi, dinero: true, nota: (v.pedidosNequi ?? 0) + ' pedidos' },
    { etiqueta: 'Ventas Bre-B', valor: v.breb, dinero: true, nota: (v.pedidosBreb ?? 0) + ' pedidos' },
    { etiqueta: 'Ventas totales', valor: v.total, dinero: true },
    { etiqueta: 'Pendientes de pago', valor: p.total, dinero: true, nota: (p.pedidos ?? 0) + ' pedidos' },
    { etiqueta: 'Gastos', valor: r.gastos, dinero: true },
  ];
  if ('costos' in r) out.push({ etiqueta: 'Costos', valor: r.costos, dinero: true });
  if ('utilidad' in r) out.push({ etiqueta: 'Utilidad', valor: r.utilidad, dinero: true });
  if ('margen' in r) out.push({ etiqueta: 'Margen', valor: (Number(r.margen) || 0) + ' %' });
  return out;
}

const MODOS = { normal: 'Catálogo', bulk: 'Compra 5+' };
export const modoTexto = (m) => MODOS[m] || String(m ?? '');

// Matriz para exportar el reporte a CSV.
export function filasCsvReporte(r) {
  const tarjetas = tarjetasReporte(r) || [];
  return [
    ['Mes', r?.month ?? ''],
    ...tarjetas.map((t) => [t.etiqueta, t.valor ?? '']),
    [],
    ['Producto', 'Sabor', 'Modo', 'Unidades', 'Total'],
    ...(Array.isArray(r?.productos) ? r.productos : []).map((x) => [
      nombreLinea(x.marca, x.modelo),
      x.sabor,
      modoTexto(x.modo),
      x.unidades,
      x.total ?? '',
    ]),
  ];
}
