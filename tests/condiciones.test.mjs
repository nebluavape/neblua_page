// S2 (cumplimiento): datos del vendedor en Ajustes, permiso por rol, indicador y publicación en site-config.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { guardarAjustes, leerAjustes, validarAjustes } from '../netlify/functions/lib/ajustes.mjs';
import { estadoConfiguracion } from '../netlify/functions/lib/estado-config.mjs';
import { publicConfig } from '../netlify/functions/site-config.mjs';
import { accion } from '../netlify/functions/ops.mjs';
import { estadoConfiguracion as filasPanel } from '../js/admin/configuracion.js';
import { ajustesDesdeFormulario, valoresAjustes } from '../js/admin/logica.js';

// Almacén falso en memoria con onlyIfMatch / onlyIfNew.
function crearCtx() {
  const datos = new Map();
  let version = 0;
  const store = (nombre) => {
    if (!datos.has(nombre)) datos.set(nombre, new Map());
    const m = datos.get(nombre);
    const parse = (e, type) => (type === 'json' ? JSON.parse(e.texto) : e.texto);
    return {
      async getWithMetadata(key, { type } = {}) {
        const e = m.get(key);
        return e ? { data: parse(e, type), etag: e.etag, metadata: {} } : null;
      },
      async get(key, { type } = {}) {
        const e = m.get(key);
        return e ? parse(e, type) : null;
      },
      async set(key, valor) {
        m.set(key, { texto: String(valor), etag: `"v${++version}"` });
      },
      async setJSON(key, valor, opts = {}) {
        const e = m.get(key);
        if (opts.onlyIfNew && e) return { modified: false };
        if (opts.onlyIfMatch && (!e || e.etag !== opts.onlyIfMatch)) return { modified: false };
        const etag = `"v${++version}"`;
        m.set(key, { texto: JSON.stringify(valor), etag });
        return { modified: true, etag };
      },
      async list({ prefix = '' } = {}) {
        return { blobs: [...m].filter(([k]) => k.startsWith(prefix)).map(([key, e]) => ({ key, etag: e.etag })) };
      },
    };
  };
  return { store, esperar: async () => {}, env: {} };
}

const VENDEDOR = {
  nombre: 'Tienda de Prueba SAS',
  identificacion: '900000000-0',
  direccion: 'Calle 1 # 2-3',
  correo: 'pqr@example.com',
};

describe('ajustes: sección vendedor', () => {
  test('recorta espacios y acepta los cuatro campos', () => {
    const out = validarAjustes({
      vendedor: {
        nombre: '  Tienda de Prueba SAS ',
        identificacion: ' 900000000-0',
        direccion: 'Calle 1 # 2-3 ',
        correo: ' pqr@example.com ',
      },
    });
    assert.deepEqual(out.vendedor, VENDEDOR);
  });

  test('correo inválido se rechaza y vacío se permite', () => {
    assert.throws(() => validarAjustes({ vendedor: { correo: 'no-es-correo' } }), /correo/i);
    assert.throws(() => validarAjustes({ vendedor: { correo: 'a b@example.com' } }), /correo/i);
    assert.equal(validarAjustes({ vendedor: { correo: '' } }).vendedor.correo, '');
  });

  test('respeta los máximos de longitud', () => {
    assert.throws(() => validarAjustes({ vendedor: { nombre: 'x'.repeat(121) } }), /120/);
    assert.throws(() => validarAjustes({ vendedor: { identificacion: 'x'.repeat(31) } }), /30/);
    assert.throws(() => validarAjustes({ vendedor: { direccion: 'x'.repeat(161) } }), /160/);
    assert.throws(() => validarAjustes({ vendedor: { correo: 'a'.repeat(120) + '@example.com' } }), /120/);
  });

  test('por defecto está vacío y se guarda y lee con fusión parcial', async () => {
    const ctx = crearCtx();
    assert.deepEqual((await leerAjustes(ctx)).vendedor, { nombre: '', identificacion: '', direccion: '', correo: '' });
    await guardarAjustes({ vendedor: VENDEDOR }, 'principal', ctx);
    await guardarAjustes({ vendedor: { correo: '' } }, 'principal', ctx);
    assert.deepEqual((await leerAjustes(ctx)).vendedor, { ...VENDEDOR, correo: '' });
  });

  test('solo el principal cambia ajustes: respaldo y encargado reciben 403 y nada se guarda', async () => {
    const ctx = crearCtx();
    for (const rol of ['respaldo', 'encargado', 'desconocido']) {
      const r = await accion('settings', { settings: { vendedor: VENDEDOR } }, rol, rol, ctx);
      assert.equal(r.status, 403, rol);
    }
    assert.equal((await leerAjustes(ctx)).vendedor.nombre, '');
    const ok = await accion('settings', { settings: { vendedor: VENDEDOR } }, 'principal', 'principal', ctx);
    assert.deepEqual(ok.settings.vendedor, VENDEDOR);
  });
});

describe('indicador de configuración', () => {
  test('marca vendedor pendiente sin datos y deja de hacerlo con nombre, identificación y correo', async () => {
    const ctx = crearCtx();
    let e = await estadoConfiguracion(ctx);
    assert.equal(e.vendedor.completo, false);
    assert.ok(e.criticos.includes('vendedor'));
    await guardarAjustes(
      { vendedor: { nombre: VENDEDOR.nombre, identificacion: VENDEDOR.identificacion } },
      'principal',
      ctx,
    );
    assert.ok((await estadoConfiguracion(ctx)).criticos.includes('vendedor'), 'falta el correo');
    await guardarAjustes({ vendedor: VENDEDOR }, 'principal', ctx);
    e = await estadoConfiguracion(ctx);
    assert.equal(e.vendedor.completo, true);
    assert.equal(e.criticos.includes('vendedor'), false);
  });

  test('solo booleanos: no devuelve los valores del vendedor', async () => {
    const ctx = crearCtx();
    await guardarAjustes({ vendedor: VENDEDOR }, 'principal', ctx);
    const texto = JSON.stringify(await estadoConfiguracion(ctx));
    for (const v of Object.values(VENDEDOR)) assert.equal(texto.includes(v), false, v);
  });

  test('el panel traduce la clave a "datos del vendedor"', () => {
    const f = filasPanel({
      turnstile: { siteKey: true, secret: true },
      whatsapp: { configurado: true },
      pagos: { nequi: true },
      stock: { sabores: 1, conStock: 1 },
      vendedor: { completo: false },
      criticos: ['vendedor'],
    });
    assert.deepEqual(f.criticos, ['datos del vendedor']);
    assert.equal(f.filas.find((x) => x.clave === 'vendedor').ok, false);
  });
});

describe('site-config publica vendedor', () => {
  test('solo los cuatro campos, como texto', () => {
    const out = publicConfig({ catalog: [], cards: [] }, { ...VENDEDOR, secreto: 'no', actualizadoPor: 'x' });
    assert.deepEqual(Object.keys(out.vendedor).sort(), ['correo', 'direccion', 'identificacion', 'nombre']);
    assert.deepEqual(out.vendedor, VENDEDOR);
  });

  test('vendedor ausente se publica con campos vacíos', () => {
    assert.deepEqual(publicConfig(null, null).vendedor, { nombre: '', identificacion: '', direccion: '', correo: '' });
  });
});

describe('formulario del panel', () => {
  test('vendedor viaja en el payload y vuelve a los valores del formulario', () => {
    const base = {
      whatsapp: '',
      horasExpiracion: 24,
      maxUnidadesPorPedido: 30,
      umbralReservas: 50,
      vendedorNombre: ' Tienda de Prueba SAS ',
      vendedorIdentificacion: '900000000-0',
      vendedorDireccion: 'Calle 1 # 2-3',
      vendedorCorreo: 'pqr@example.com',
    };
    const payload = ajustesDesdeFormulario(base);
    assert.deepEqual(payload.vendedor, VENDEDOR);
    assert.equal(valoresAjustes({ vendedor: VENDEDOR }).vendedorCorreo, 'pqr@example.com');
  });
});
