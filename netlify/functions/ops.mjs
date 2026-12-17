import { randomUUID } from 'node:crypto';
import { respond, clean, role, identity, requireRole, originOK, rolesAvailable } from './auth.mjs';
import { DEFAULT_CATALOG, DEFAULT_BULK } from './catalog-defaults.mjs';
import { actualizar } from './lib/blobs.mjs';
import { contexto, ErrorValidacion } from './lib/contexto.mjs';
import { guardarAjustes, leerAjustes } from './lib/ajustes.mjs';
import { listarAuditoria, registrarAuditoria } from './lib/auditoria.mjs';
import { cambiosCatalogo, claveStock, leerCatalogos, limpiarFicha, resumenStock } from './lib/catalogo.mjs';
import { parsearCSV } from './lib/csv.mjs';
import { estadoConfiguracion } from './lib/estado-config.mjs';
import { expirarVencidos } from './lib/expiracion.mjs';
import {
  MAX_FILAS_CARGA,
  ajustar,
  ajustarVarios,
  leerInventario,
  sumarReservadas,
  validarCargaStock,
} from './lib/inventario.mjs';
import { migrarV25 } from './lib/migracion.mjs';
import {
  ESTADOS,
  ESTADOS_ENCARGADO,
  accionesPermitidas,
  listarPedidosMes,
  obtenerPedido,
  transicionar,
  vistaPedido,
} from './lib/pedidos.mjs';
import { formatoCOP, mensajesPedido } from './lib/plantillas.mjs';
import { calcularReporte } from './lib/reportes.mjs';
import { calcularMetricas, mesAnterior } from './lib/metricas.mjs';

// Almacenes antiguos: V25 solo se LEE (auditoría y comprobantes históricos). Los reportes usan v31.
const OS = 'neblua-orders-v25',
  CS = 'neblua-site-config-v23',
  FS = 'neblua-finance-v30';
const catalogKey = 'site-v23',
  financeKey = 'state';
const now = () => new Date().toISOString();
const emptyFinance = () => ({ expenses: [], audit: [] });
const defaults = () => ({ catalog: DEFAULT_CATALOG, cards: DEFAULT_BULK });
const leer = async (ctx, storeName, key, fallback) =>
  (await ctx.store(storeName).get(key, { type: 'json', consistency: 'strong' })) || fallback();
async function tx(ctx, storeName, key, fallback, fn) {
  const r = await actualizar(ctx.store(storeName), key, fn, { inicial: fallback, esperar: ctx.esperar });
  if (r.conflicto) return { error: 'Conflicto por cambios simultáneos. Vuelve a intentar.', status: 409 };
  return r;
}
const fail = (message, status = 400) => ({ error: message, status });
const audit = (s, user, type, detail) => {
  s.audit ??= [];
  s.audit.push({ id: randomUUID(), at: now(), by: user, type, detail: clean(detail, 280) });
  if (s.audit.length > 10000) s.audit = s.audit.slice(-10000);
};
const checkMoney = (x, allowZero = false) =>
  Number.isSafeInteger(Number(x)) && Number(x) >= (allowZero ? 0 : 1) && Number(x) <= 100000000;
// Solo rutas locales conocidas o imágenes servidas por la función media. Las fotos en
// base64 (data:) ya no se guardan en el catálogo: se suben con uploadPhoto.
const PHOTO_PATTERNS = [
  /^\/assets\/(catalogo|compras5|marca)\/[a-z0-9_-]+\.(webp|jpg|jpeg|png)$/,
  /^\/\.netlify\/functions\/media\?key=[a-f0-9-]{36}$/,
];
export function safePhoto(value) {
  const s = String(value ?? '');
  if (!s) return '';
  if (s.startsWith('data:')) throw Error('Vuelve a subir la foto desde el panel.');
  if (!PHOTO_PATTERNS.some((re) => re.test(s))) throw Error('Imagen inválida.');
  return s;
}
function product(p) {
  if (!p || !/^[a-z0-9_-]{1,48}$/.test(String(p.id || ''))) throw Error('ID de producto inválido.');
  const brand = clean(p.brand, 80),
    model = clean(p.model, 100),
    flavors = [...new Set((Array.isArray(p.flavors) ? p.flavors : []).map((x) => clean(x, 90)).filter(Boolean))].slice(
      0,
      40,
    );
  if (!brand || !model || !flavors.length) throw Error('Completa marca, referencia y sabores.');
  if (!checkMoney(p.price)) throw Error('Precio inválido.');
  if (!checkMoney(p.cost ?? 0, true)) throw Error('Costo inválido.');
  const status = ['publicado', 'agotado', 'oculto', 'archivado'].includes(p.status) ? p.status : 'publicado';
  const ficha = limpiarFicha(p.ficha);
  return {
    id: p.id,
    brand,
    model,
    puffs: clean(p.puffs, 80),
    description: clean(p.description, 600),
    ...(ficha && { ficha }),
    photo: safePhoto(p.photo),
    photoBox: safePhoto(p.photoBox),
    price: Number(p.price),
    cost: Number(p.cost || 0),
    flavors,
    accent: /^#[a-fA-F0-9]{6}$/.test(p.accent || '') ? p.accent : '#6ad5ff',
    sample: flavors.includes(p.sample) ? p.sample : flavors[0],
    status,
    visible: status === 'publicado',
    order: Math.max(0, Math.min(9999, Number(p.order) || 0)),
    updatedAt: now(),
  };
}
function getMonth(v) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(v || '') ? v : now().slice(0, 7);
}
// Los errores pueden traer detalle (p. ej. `errores` de stockBulk); `status` nunca va al cuerpo.
function out(r, ok = 200) {
  if (!r.error) return respond(r, ok);
  const { status, ...cuerpo } = r;
  return respond(cuerpo, status || 400);
}
const CATALOGOS = { normal: 'catalog', bulk: 'cards' };

export async function vistaGet(view, url, r, ctx = contexto()) {
  const month = getMonth(url.searchParams.get('month'));
  if (view === 'dashboard') {
    const [pedidos, inv, catalogos, anteriores, finanzas] = await Promise.all([
      listarPedidosMes(month, ctx),
      leerInventario(ctx),
      leerCatalogos(ctx),
      r === 'encargado' ? [] : listarPedidosMes(mesAnterior(month), ctx),
      r === 'principal' ? leer(ctx, FS, financeKey, emptyFinance) : null,
    ]);
    const stock = resumenStock(catalogos, inv.stock);
    const porEstado = Object.fromEntries(ESTADOS.map((e) => [e, pedidos.filter((p) => p.estado === e).length]));
    const summary = {
      porEstado,
      sinGuia: pedidos.filter((p) => p.estado === 'enviado' && !p.envio?.guia).length,
      outOfStock: stock.sinStock,
      lowStock: stock.bajo,
    };
    // Lista permitida: solo principal y respaldo ven pendientes de pago.
    if (r !== 'principal' && r !== 'respaldo') delete summary.porEstado.pendiente_pago;
    const metricas = calcularMetricas({
      pedidos,
      anteriores,
      gastos: finanzas?.expenses || [],
      mes: month,
      rol: r,
      ahora: new Date(),
    });
    return { role: r, summary, month, metricas };
  }
  if (view === 'orders') {
    // Respaldo perezoso de la función programada.
    await expirarVencidos(new Date(), ctx).catch((e) => console.error('expiracion perezosa', e));
    const estado = clean(url.searchParams.get('estado'), 30),
      q = clean(url.searchParams.get('q'), 20).toUpperCase();
    let pedidos = await listarPedidosMes(month, ctx);
    if (r === 'encargado') pedidos = pedidos.filter((p) => ESTADOS_ENCARGADO.includes(p.estado));
    if (estado) pedidos = pedidos.filter((p) => p.estado === estado);
    if (q) pedidos = pedidos.filter((p) => p.numero.includes(q));
    const res = { role: r, month, orders: pedidos.map((p) => vistaPedido(p, r)) };
    if (r === 'principal' || r === 'respaldo') {
      const [inv, ajustes] = await Promise.all([leerInventario(ctx), leerAjustes(ctx)]);
      res.reservadas = sumarReservadas(inv);
      res.umbralSuperado = res.reservadas > ajustes.umbralReservas;
    }
    return res;
  }
  if (view === 'order') {
    const p = await obtenerPedido(clean(url.searchParams.get('numero'), 20).toUpperCase(), ctx);
    if (!p || (r === 'encargado' && !ESTADOS_ENCARGADO.includes(p.estado))) return fail('Pedido no encontrado.', 404);
    // Las plantillas se rellenan aquí: las llaves de pago nunca salen hacia el encargado.
    const ajustes = await leerAjustes(ctx);
    return {
      order: vistaPedido(p, r),
      acciones: accionesPermitidas(p.estado, r),
      mensajes: mensajesPedido(p, ajustes, r),
    };
  }
  if (view === 'inventory') {
    const [inv, ajustes] = await Promise.all([leerInventario(ctx), leerAjustes(ctx)]);
    const reservadas = sumarReservadas(inv);
    return {
      stock: inv.stock,
      reservadas,
      umbralSuperado: reservadas > ajustes.umbralReservas,
      movimientos: r === 'principal' ? inv.movimientos.slice().reverse() : [],
    };
  }
  if (view === 'settings') {
    if (r !== 'principal') return fail('No autorizado.', 403);
    return { settings: await leerAjustes(ctx), rolesConfigured: rolesAvailable() };
  }
  if (view === 'configStatus') {
    if (r !== 'principal') return fail('No autorizado.', 403);
    return await estadoConfiguracion(ctx);
  }
  if (view === 'catalog') {
    if (r !== 'principal') return fail('No autorizado.', 403);
    const cs = await leer(ctx, CS, catalogKey, defaults);
    return { catalog: cs.catalog || DEFAULT_CATALOG, cards: cs.cards || DEFAULT_BULK };
  }
  if (view === 'expenses') {
    if (r === 'encargado') return fail('No autorizado.', 403);
    const fs = await leer(ctx, FS, financeKey, emptyFinance);
    return { expenses: (fs.expenses || []).slice().reverse() };
  }
  // Reportes sobre los pedidos v31 del mes: solo el principal (ADR-027; respaldo = pagos y gastos).
  if (view === 'reports') {
    if (r !== 'principal') return fail('No autorizado.', 403);
    const [pedidos, fs] = await Promise.all([listarPedidosMes(month, ctx), leer(ctx, FS, financeKey, emptyFinance)]);
    return { report: calcularReporte(pedidos, fs.expenses || [], month, r) };
  }
  if (view === 'audit') {
    if (r !== 'principal') return fail('No autorizado.', 403);
    const [os, fs, cs, nuevos] = await Promise.all([
      leer(ctx, OS, 'state', () => ({})),
      leer(ctx, FS, financeKey, emptyFinance),
      leer(ctx, CS, catalogKey, defaults),
      listarAuditoria(month, ctx),
    ]);
    const v31 = nuevos.map((e) => ({ at: e.en, by: e.por, type: e.tipo, detail: e.detalle }));
    return {
      audit: [...v31, ...(os.audit || []), ...(fs.audit || []), ...(cs.audit || [])]
        .sort((a, b) => String(b.at).localeCompare(String(a.at)))
        .slice(0, 2000),
    };
  }
  // Comprobantes históricos de V25 (solo lectura, ADR-005).
  if (view === 'proof') {
    if (r === 'encargado') return fail('No autorizado.', 403);
    const id = clean(url.searchParams.get('id'), 36);
    if (!/^[a-f0-9-]{36}$/.test(id)) return fail('Identificador inválido.');
    const image = await ctx.store('neblua-order-proofs-v25').get(id, { type: 'text' });
    return image ? { image } : fail('No hay comprobante.', 404);
  }
  return fail('Consulta inválida.');
}

// Filas de stockBulk desde `filas` o `csv` (encabezado opcional: primera fila que empieza por "id").
function filasCarga(d) {
  if (typeof d.csv === 'string') {
    if (d.csv.length > 100_000) return { error: 'El CSV es demasiado grande.' };
    const filas = parsearCSV(d.csv);
    if (filas.length && filas[0].campos[0].toLowerCase() === 'id' && !/^\d+$/.test(filas[0].campos[2] || ''))
      filas.shift();
    return {
      filas: filas.map(({ fila, campos }) => ({
        fila,
        id: campos[0],
        sabor: campos[1],
        cantidad: campos[2],
        n: campos.length,
      })),
    };
  }
  if (!Array.isArray(d.filas)) return { error: 'Envía `filas` o `csv`.' };
  return {
    filas: d.filas.map((f, i) => ({ fila: i + 1, id: f?.id, sabor: f?.sabor, cantidad: f?.cantidad, n: 3 })),
  };
}

async function cargaMasiva(d, actor, ctx) {
  const modo = d.modo;
  if (!['ajuste', 'entrada'].includes(modo)) return fail('Modo inválido: usa ajuste o entrada.');
  const leidas = filasCarga(d);
  if (leidas.error) return fail(leidas.error);
  const filas = leidas.filas.map((f) => ({ ...f, id: clean(f.id, 48), sabor: clean(f.sabor, 90) }));
  if (!filas.length) return fail('No hay filas para cargar.');
  if (filas.length > MAX_FILAS_CARGA) return fail(`Máximo ${MAX_FILAS_CARGA} filas por carga.`);
  const malFormadas = filas
    .filter((f) => f.n !== 3)
    .map((f) => ({ fila: f.fila, error: 'Cada fila debe tener id, sabor y cantidad.' }));
  const v = validarCargaStock(
    filas.filter((f) => f.n === 3),
    await leerCatalogos(ctx),
    modo,
  );
  const errores = [...malFormadas, ...v.errores].sort((a, b) => a.fila - b.fila);
  if (errores.length) return { error: 'Hay filas inválidas; no se aplicó ningún cambio.', status: 400, errores };
  const res = await ajustarVarios(v.filas, modo, actor, 'carga masiva', ctx);
  if (res.conflicto) return fail('Conflicto por cambios simultáneos. Vuelve a intentar.', 409);
  if (res.error) return res;
  await registrarAuditoria('inventario', `Carga masiva (${modo}): ${v.filas.length} filas`, actor, ctx);
  return {
    aplicadas: v.filas.length,
    cambios: res.cambios.map((c, i) => ({
      id: v.filas[i].id,
      sabor: v.filas[i].sabor,
      antes: c.antes,
      despues: c.despues,
    })),
  };
}

// Edición rápida del precio (y costo opcional) de UN producto de UN catálogo.
async function editarPrecio(d, actor, ctx) {
  const nombre = d.catalogo,
    mode = CATALOGOS[nombre];
  if (!Object.hasOwn(CATALOGOS, nombre)) return fail('Catálogo inválido: usa normal o bulk.');
  const id = clean(d.id, 48);
  if (!checkMoney(d.precio)) return fail('Precio inválido.');
  const conCosto = d.costo !== undefined && d.costo !== null && d.costo !== '';
  if (conCosto && !checkMoney(d.costo, true)) return fail('Costo inválido.');
  let antes = null;
  const res = await tx(ctx, CS, catalogKey, defaults, (s) => {
    s[mode] = Array.isArray(s[mode]) ? s[mode] : defaults()[mode];
    const p = s[mode].find((x) => x?.id === id);
    if (!p) return fail('Producto no encontrado en ese catálogo.', 404);
    antes = { price: Number(p.price), cost: Number(p.cost || 0) };
    p.price = Number(d.precio);
    if (conCosto) p.cost = Number(d.costo);
    p.updatedAt = now();
    s.updatedAt = now();
    return { producto: { id: p.id, price: p.price, cost: Number(p.cost || 0) } };
  });
  if (res.error) return res;
  const costo = conCosto && antes.cost !== Number(d.costo) ? '; costo actualizado' : '';
  await registrarAuditoria(
    'precio',
    `precio: ${nombre}/${id} ${formatoCOP(antes.price)} → ${formatoCOP(res.producto.price)}${costo}`,
    actor,
    ctx,
  );
  return { producto: res.producto };
}

export async function accion(action, d, r, actor, ctx = contexto()) {
  if (action === 'transition' || action === 'cancel') {
    const a = action === 'cancel' ? 'cancelado' : clean(d.estado, 30);
    const res = await transicionar(clean(d.numero, 20).toUpperCase(), a, actor, r, d.datos || {}, ctx);
    return res.error ? res : { order: vistaPedido(res.pedido, r) };
  }
  if (action === 'stock') {
    if (r !== 'principal') return fail('Solo el administrador principal ajusta existencias.', 403);
    const id = clean(d.id, 48),
      flavor = clean(d.flavor, 90);
    const { normal, bulk } = await leerCatalogos(ctx);
    if (![...normal, ...bulk].some((p) => p.id === id && p.flavors?.includes(flavor)))
      return fail('Referencia o sabor no existe.');
    const res = await ajustar(claveStock(id, flavor), clean(d.kind, 20), d.qty, actor, clean(d.note, 200), ctx);
    if (res.conflicto) return fail('Conflicto por cambios simultáneos. Vuelve a intentar.', 409);
    if (res.error) return res;
    await registrarAuditoria('inventario', `${d.kind}: ${id} / ${flavor}: ${res.antes} → ${res.despues}`, actor, ctx);
    return { stock: res.despues };
  }
  if (action === 'stockBulk') {
    if (r !== 'principal') return fail('Solo el administrador principal ajusta existencias.', 403);
    return cargaMasiva(d, actor, ctx);
  }
  if (action === 'price') {
    if (r !== 'principal') return fail('Solo el administrador principal cambia precios.', 403);
    return editarPrecio(d, actor, ctx);
  }
  if (action === 'settings') {
    if (r !== 'principal') return fail('Solo el principal puede cambiar los ajustes.', 403);
    const res = await guardarAjustes(d.settings || {}, actor, ctx);
    return res.error ? res : { settings: res.ajustes };
  }
  if (action === 'migrateV25') {
    if (r !== 'principal') return fail('No autorizado.', 403);
    return { migracion: await migrarV25({ dryRun: d.dryRun !== false, actor }, ctx) };
  }
  if (action === 'expireNow') {
    if (r !== 'principal') return fail('No autorizado.', 403);
    return { expiracion: await expirarVencidos(new Date(), ctx) };
  }
  if (action === 'uploadPhoto') {
    if (r !== 'principal') return fail('No autorizado.', 403);
    const data = String(d.image || '');
    if (!/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(data) || data.length > 550000)
      return fail('Imagen inválida o mayor de 400 KB.');
    const id = randomUUID();
    await ctx.store('neblua-product-images-v30').set(id, data);
    return { url: '/.netlify/functions/media?key=' + id };
  }
  if (action === 'catalogSave') {
    if (r !== 'principal') return fail('Solo el administrador principal edita el catálogo.', 403);
    const mode = d.mode === 'bulk' ? 'cards' : 'catalog',
      items = d.products;
    if (!Array.isArray(items) || items.length > 60) return fail('Máximo 60 productos.');
    const parsed = items.map(product).sort((a, b) => a.order - b.order);
    if (new Set(parsed.map((x) => x.id)).size !== parsed.length) return fail('IDs duplicados.');
    let previo = [];
    const res = await tx(ctx, CS, catalogKey, defaults, (s) => {
      previo = Array.isArray(s[mode]) ? s[mode] : defaults()[mode];
      s[mode] = parsed;
      s.updatedAt = now();
      audit(s, actor, 'catalogo', `Actualización de ${mode}, ${parsed.length} productos`);
      return { saved: parsed.length };
    });
    if (res.error) return res;
    const nombre = mode === 'cards' ? 'bulk' : 'normal';
    for (const linea of cambiosCatalogo(previo, parsed, nombre))
      await registrarAuditoria(linea.startsWith('precio') ? 'precio' : 'catalogo', linea, actor, ctx);
    return res;
  }
  if (action === 'expense') {
    if (r === 'encargado') return fail('Sin permisos para gastos.', 403);
    const amount = Number(d.amount),
      date = clean(d.date, 10),
      concept = clean(d.concept, 150),
      category = clean(d.category, 60),
      method = clean(d.method, 60),
      notes = clean(d.notes, 300);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !concept || !checkMoney(amount) || !category)
      return fail('Completa fecha, concepto, categoría y valor válido.');
    return tx(ctx, FS, financeKey, emptyFinance, (s) => {
      s.expenses ??= [];
      const expense = { id: randomUUID(), date, concept, category, amount, method, notes, by: actor, createdAt: now() };
      s.expenses.push(expense);
      audit(s, actor, 'gasto', `${concept}: $${amount}`);
      return { expense };
    });
  }
  return fail('Acción no reconocida.');
}

export default async function handler(req) {
  try {
    const r = role(req),
      actor = identity(req)?.username || 'desconocido',
      url = new URL(req.url),
      ctx = contexto();
    if (!r) return requireRole(req, ['principal', 'respaldo', 'encargado']);
    if (req.method === 'GET') return out(await vistaGet(url.searchParams.get('view') || 'dashboard', url, r, ctx));
    if (req.method !== 'POST' || !originOK(req)) return respond({ error: 'Método u origen no autorizado.' }, 403);
    const raw = await req.text();
    if (raw.length > 3_500_000) return respond({ error: 'Solicitud demasiado grande.' }, 413);
    let d;
    try {
      d = JSON.parse(raw || '{}');
    } catch {
      return respond({ error: 'Formato JSON inválido.' }, 400);
    }
    return out(await accion(clean(d.action, 60), d, r, actor, ctx));
  } catch (e) {
    if (e instanceof ErrorValidacion) return respond({ error: e.message }, 400);
    if (/(Foto|Imagen|Vuelve a subir|ID de producto|Completa marca|Precio inválido|Costo inválido)/.test(e.message))
      return respond({ error: e.message }, 400);
    console.error('ops', e);
    return respond({ error: 'No se pudo completar la operación. Consulta los registros de Netlify.' }, 500);
  }
}
