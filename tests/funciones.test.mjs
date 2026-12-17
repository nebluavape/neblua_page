// Tests de la lógica pura de las Netlify Functions (sin Blobs ni red).
import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { safePhoto } from '../netlify/functions/ops.mjs';
import { sessionValue, verifySession } from '../netlify/functions/auth.mjs';
import { captchaMode } from '../netlify/functions/orders.mjs';
import { publicConfig } from '../netlify/functions/site-config.mjs';
import { DEFAULT_CATALOG, DEFAULT_BULK } from '../netlify/functions/catalog-defaults.mjs';

describe('safePhoto', () => {
  const validas = [
    '',
    '/assets/catalogo/mo.webp',
    '/assets/compras5/bang.webp',
    '/assets/marca/logo.png',
    '/assets/catalogo/foto_1-a.jpeg',
    '/assets/catalogo/os.jpg',
    '/.netlify/functions/media?key=0f8fad5b-d9cb-469f-a165-70867728950e',
  ];
  for (const foto of validas)
    test(`acepta ${JSON.stringify(foto)}`, () => {
      assert.equal(safePhoto(foto), foto);
    });

  test('acepta null o undefined como cadena vacía', () => {
    assert.equal(safePhoto(undefined), '');
    assert.equal(safePhoto(null), '');
  });

  test('rechaza data: con mensaje para volver a subir', () => {
    assert.throws(() => safePhoto('data:image/png;base64,AAAA'), { message: 'Vuelve a subir la foto desde el panel.' });
  });

  const invalidas = [
    'javascript:alert(1)',
    '/assets/../admin.html',
    '/assets/catalogo/../../x.webp',
    '/assets/catalogo/mo.webp"onerror="alert(1)',
    "/assets/catalogo/mo'.webp",
    '/assets/catalogo/mo .webp',
    ' /assets/catalogo/mo.webp',
    '/assets/catalogo/MO.webp',
    '/assets/catalogo/mo.svg',
    '/assets/otra/mo.webp',
    '/assets/catalogo/sub/mo.webp',
    'https://evil.example/mo.webp',
    '//evil.example/mo.webp',
    '/.netlify/functions/media?key=../../x',
    '/.netlify/functions/media?key=0f8fad5b-d9cb-469f-a165-70867728950e&x=1',
    '/assets/catalogo/mo.webp\n',
  ];
  for (const foto of invalidas)
    test(`rechaza ${JSON.stringify(foto)}`, () => {
      assert.throws(() => safePhoto(foto), { message: 'Imagen inválida.' });
    });
});

describe('cookie de sesión', () => {
  const HORA = 3600 * 1000;
  beforeEach(() => {
    process.env.NEBLUA_SESSION_SECRET = 'secreto-de-prueba-con-mas-de-32-caracteres';
    process.env.NEBLUA_ADMIN_PASSWORD = 'clave-de-prueba-larga-1';
    delete process.env.NEBLUA_USERS_JSON;
  });

  test('tiene el formato usuario.rol.expira.firma', () => {
    const exp = String(Date.now() + HORA);
    const valor = sessionValue('principal', 'principal', exp, 'clave-de-prueba-larga-1');
    assert.match(valor, /^principal\.principal\.\d{13}\.[a-f0-9]{64}$/);
  });

  test('una cookie válida devuelve la identidad', () => {
    const valor = sessionValue('principal', 'principal', String(Date.now() + HORA), 'clave-de-prueba-larga-1');
    assert.deepEqual(verifySession(valor), { username: 'principal', role: 'principal' });
  });

  test('una cookie expirada se rechaza', () => {
    const valor = sessionValue('principal', 'principal', String(Date.now() - 1000), 'clave-de-prueba-larga-1');
    assert.equal(verifySession(valor), null);
  });

  test('una firma alterada se rechaza', () => {
    const valor = sessionValue('principal', 'principal', String(Date.now() + HORA), 'clave-de-prueba-larga-1');
    const ultimo = valor.at(-1) === '0' ? '1' : '0';
    assert.equal(verifySession(valor.slice(0, -1) + ultimo), null);
  });

  test('cambiar el rol en la cookie invalida la firma', () => {
    const valor = sessionValue('principal', 'principal', String(Date.now() + HORA), 'clave-de-prueba-larga-1');
    assert.equal(verifySession(valor.replace('principal.principal', 'principal.encargado')), null);
  });

  test('cambiar la contraseña invalida la sesión', () => {
    const valor = sessionValue('principal', 'principal', String(Date.now() + HORA), 'clave-de-prueba-larga-1');
    process.env.NEBLUA_ADMIN_PASSWORD = 'otra-clave-de-prueba-larga';
    assert.equal(verifySession(valor), null);
  });

  test('la cookie antigua con stamp ya no es válida', () => {
    const valor = sessionValue('principal', 'principal', String(Date.now() + HORA), 'clave-de-prueba-larga-1');
    const [u, r, exp, firma] = valor.split('.');
    assert.equal(verifySession(`${u}.${r}.${exp}.abcdef123456.${firma}`), null);
  });

  test('sin secreto configurado no hay sesión', () => {
    const valor = sessionValue('principal', 'principal', String(Date.now() + HORA), 'clave-de-prueba-larga-1');
    process.env.NEBLUA_SESSION_SECRET = '';
    assert.equal(verifySession(valor), null);
  });
});

describe('decisión de Turnstile', () => {
  test('con secret se verifica el token', () => {
    assert.equal(captchaMode({ NEBLUA_TURNSTILE_SECRET: 'x' }), 'verify');
    assert.equal(captchaMode({ NEBLUA_TURNSTILE_SECRET: 'x', NETLIFY_DEV: 'true' }), 'verify');
  });
  test("sin secret y NETLIFY_DEV='true' se permite (solo desarrollo local)", () => {
    assert.equal(captchaMode({ NETLIFY_DEV: 'true' }), 'skip');
  });
  test('sin secret y sin NETLIFY_DEV se rechaza', () => {
    assert.equal(captchaMode({}), 'disabled');
  });
  test("NETLIFY_DEV='1' no permite saltarse la verificación", () => {
    assert.equal(captchaMode({ NETLIFY_DEV: '1' }), 'disabled');
    assert.equal(captchaMode({ NETLIFY_DEV: 'TRUE' }), 'disabled');
  });
});

describe('mapeo de site-config', () => {
  const CAMPOS = [
    'id',
    'brand',
    'model',
    'puffs',
    'description',
    'price',
    'flavors',
    'photo',
    'photoBox',
    'sample',
    'accent',
    'status',
    'order',
  ].sort();
  const base = {
    brand: 'B',
    model: 'M',
    puffs: '1',
    price: 1000,
    flavors: ['a'],
    photo: '',
    sample: 'a',
    accent: '#000000',
  };

  test('devuelve exactamente { catalog, cards, updatedAt }', () => {
    const out = publicConfig({ catalog: [], cards: [], updatedAt: '2026-01-01' });
    assert.deepEqual(Object.keys(out).sort(), ['cards', 'catalog', 'updatedAt']);
    assert.equal(out.updatedAt, '2026-01-01');
  });

  test('filtra estados y trata los antiguos sin status como publicado', () => {
    const catalog = [
      { ...base, id: 'pub', status: 'publicado' },
      { ...base, id: 'ago', status: 'agotado' },
      { ...base, id: 'ocu', status: 'oculto' },
      { ...base, id: 'arc', status: 'archivado' },
      { ...base, id: 'viejo' },
      { ...base, id: 'viejoinvisible', visible: false },
    ];
    const out = publicConfig({ catalog, cards: [] });
    assert.deepEqual(
      out.catalog.map((p) => p.id),
      ['pub', 'ago', 'viejo'],
    );
    assert.equal(out.catalog.find((p) => p.id === 'viejo').status, 'publicado');
  });

  test('nunca incluye cost y los campos son exactos', () => {
    const out = publicConfig({ catalog: [{ ...base, id: 'x', cost: 500, visible: true, extra: 1 }], cards: [] });
    assert.deepEqual(Object.keys(out.catalog[0]).sort(), CAMPOS);
    assert.equal('cost' in out.catalog[0], false);
  });

  test('ordena por order cuando existe', () => {
    const catalog = [
      { ...base, id: 'c', order: 3 },
      { ...base, id: 'a', order: 1 },
      { ...base, id: 'b', order: 2 },
    ];
    assert.deepEqual(
      publicConfig({ catalog, cards: [] }).catalog.map((p) => p.id),
      ['a', 'b', 'c'],
    );
  });

  test('sin datos guardados usa los defaults, con fotos WebP locales', () => {
    const out = publicConfig(null);
    assert.equal(out.catalog.length, DEFAULT_CATALOG.length);
    assert.equal(out.cards.length, DEFAULT_BULK.length);
    assert.equal(out.updatedAt, null);
    for (const p of out.catalog) assert.equal(p.photo, `/assets/catalogo/${p.id}.webp`);
    for (const p of out.cards) assert.equal(p.photo, `/assets/compras5/${p.id}.webp`);
    for (const p of [...out.catalog, ...out.cards]) assert.doesNotThrow(() => safePhoto(p.photo));
  });
});
