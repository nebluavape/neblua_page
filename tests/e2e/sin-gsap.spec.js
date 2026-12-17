// js/motion.js sin GSAP: con /js/vendor/ bloqueado el módulo se evalúa igual y cada helper usa su respaldo sin
// animación (el modal atrapa y devuelve el foco, el toast se anuncia, el panel abre y cierra, las promesas se
// cumplen). Un caso de control con GSAP evita que la prueba pase por accidente.
/* global window, document, localStorage, getComputedStyle, setTimeout -- los evaluate corren en el navegador */
import { test, expect } from '@playwright/test';

// La verificación de edad se da por aceptada para que su diálogo no tape la página.
async function prepararPagina(page, { bloquearVendor }) {
  const errores = [];
  page.on('pageerror', (e) => errores.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem('neblua_edad_v1', JSON.stringify({ aceptada: true, fecha: new Date().toISOString() }));
  });
  if (bloquearVendor) await page.route('**/js/vendor/**', (r) => r.abort());
  await page.goto('/catalogo');
  // Las páginas aún no importan motion.js ni css/componentes.css (TASK-004): se cargan aquí. Sin componentes.css,
  // el `.toast` viejo de la V30 (display: none) taparía el toast nuevo.
  const importo = await page.evaluate(async () => {
    try {
      const hoja = document.createElement('link');
      hoja.rel = 'stylesheet';
      hoja.href = '/css/componentes.css';
      await new Promise((listo, fallo) => {
        hoja.onload = listo;
        hoja.onerror = fallo;
        document.head.append(hoja);
      });
      window.motion = await import('/js/motion.js');
      return true;
    } catch (e) {
      return String(e);
    }
  });
  expect(importo).toBe(true);
  return errores;
}

// Corre `fn` en la página con un límite corto: una promesa colgada falla en vez de agotar el test.
const conLimite = (page, fn) =>
  Promise.race([page.evaluate(fn), new Promise((_, no) => setTimeout(() => no(new Error('promesa colgada')), 4000))]);

// Monta un <dialog class="modal"> con dos botones y un disparador fuera; enfoca el disparador.
async function montarModal(page, { obligatorio = false } = {}) {
  await page.evaluate((obligatorio) => {
    document.querySelector('#prueba-dialogo')?.remove();
    document.querySelector('#prueba-disparador')?.remove();
    const disparador = document.createElement('button');
    disparador.id = 'prueba-disparador';
    disparador.textContent = 'Abrir';
    const dialogo = document.createElement('dialog');
    dialogo.id = 'prueba-dialogo';
    dialogo.className = 'modal';
    if (obligatorio) dialogo.setAttribute('data-obligatorio', '');
    for (const texto of ['Uno', 'Dos']) {
      const b = document.createElement('button');
      b.textContent = texto;
      dialogo.append(b);
    }
    document.body.append(disparador, dialogo);
    disparador.focus();
  }, obligatorio);
}

const focoDentro = (page) =>
  page.evaluate(() => {
    const d = document.querySelector('#prueba-dialogo');
    return d.contains(document.activeElement);
  });

async function probarModal(page) {
  await montarModal(page);
  await conLimite(page, () => window.motion.abrirModal(document.querySelector('#prueba-dialogo')));
  expect(await page.evaluate(() => document.querySelector('#prueba-dialogo').open)).toBe(true);
  expect(await focoDentro(page)).toBe(true);
  const conRespaldoCss = await page.evaluate(() =>
    document.querySelector('#prueba-dialogo').classList.contains('modal-css'),
  );
  // Foco atrapado: Tab repetido no sale del diálogo (Chromium puede pasar por la barra del navegador, que no es
  // parte del documento: activeElement queda en body; se acepta solo el diálogo o sus descendientes).
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Tab');
    const fuera = await page.evaluate(() => {
      const d = document.querySelector('#prueba-dialogo');
      const a = document.activeElement;
      return a !== document.body && !d.contains(a);
    });
    expect(fuera).toBe(false);
  }
  await conLimite(page, () => window.motion.cerrarModal(document.querySelector('#prueba-dialogo')));
  expect(await page.evaluate(() => document.querySelector('#prueba-dialogo').open)).toBe(false);
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('prueba-disparador');
  return conRespaldoCss;
}

test.describe('motion.js sin GSAP (vendor bloqueado)', () => {
  let errores;
  test.beforeEach(async ({ page }) => {
    errores = await prepararPagina(page, { bloquearVendor: true });
  });
  test.afterEach(() => {
    expect(errores).toEqual([]);
  });

  test('el import de motion.js no falla y GSAP queda ausente', async ({ page }) => {
    // Pasado el respaldo de 1,5 s, entradaHero quita hero-espera y momentoScroll devuelve una limpieza vacía.
    const r = await conLimite(page, async () => {
      document.documentElement.classList.add('hero-espera');
      const raiz = document.createElement('div');
      document.body.append(raiz);
      const limpiarHero = await window.motion.entradaHero(raiz);
      const limpiarScroll = await window.motion.momentoScroll('hero', raiz);
      const limpiarNeblina = window.motion.neblina(raiz);
      limpiarHero();
      limpiarScroll();
      limpiarNeblina();
      return {
        espera: document.documentElement.classList.contains('hero-espera'),
        gsap: typeof window.gsap,
      };
    });
    expect(r).toEqual({ espera: false, gsap: 'undefined' });
  });

  test('modal: abre, atrapa el foco, cierra y devuelve el foco', async ({ page }) => {
    expect(await probarModal(page)).toBe(true);
  });

  test('modal: Esc cierra uno normal y no uno obligatorio', async ({ page }) => {
    await montarModal(page);
    await conLimite(page, () => window.motion.abrirModal(document.querySelector('#prueba-dialogo')));
    await page.keyboard.press('Escape');
    await expect.poll(() => page.evaluate(() => document.querySelector('#prueba-dialogo').open)).toBe(false);
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('prueba-disparador');

    await montarModal(page, { obligatorio: true });
    await conLimite(page, () => window.motion.abrirModal(document.querySelector('#prueba-dialogo')));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => document.querySelector('#prueba-dialogo').open)).toBe(true);
    expect(await focoDentro(page)).toBe(true);
  });

  test('toast: se muestra y se anuncia', async ({ page }) => {
    await page.evaluate(() => window.motion.toast('Agregado: prueba'));
    const aviso = page.locator('.toasts .toast', { hasText: 'Agregado: prueba' });
    await expect(aviso).toBeVisible();
    await expect(page.locator('.toasts')).toHaveAttribute('role', 'status');
  });

  test('panel: abre y cierra con sus promesas cumplidas', async ({ page }) => {
    await page.evaluate(() => {
      const panel = document.createElement('div');
      panel.id = 'prueba-panel';
      panel.hidden = true;
      const caja = document.createElement('div');
      caja.setAttribute('data-panel-caja', '');
      caja.textContent = 'Carrito';
      panel.append(caja);
      document.body.append(panel);
    });
    const panel = page.locator('#prueba-panel');
    await conLimite(page, () => window.motion.abrirPanel(document.querySelector('#prueba-panel')));
    await expect(panel).toBeVisible();
    await expect(panel).toHaveAttribute('data-abierto', 'true');
    await conLimite(page, () => window.motion.cerrarPanel(document.querySelector('#prueba-panel')));
    await expect(panel).toBeHidden();
    expect(await page.evaluate(() => document.querySelector('#prueba-panel').hidden)).toBe(true);
  });

  test('progreso, cruzar, reordenarConFlip y volarAlCarrito funcionan sin animar', async ({ page }) => {
    const r = await conLimite(page, async () => {
      const m = window.motion;
      const barra = document.createElement('div');
      barra.setAttribute('aria-valuemax', '5');
      const relleno = document.createElement('div');
      relleno.className = 'barra-progreso-relleno';
      barra.append(relleno);
      document.body.append(barra);
      m.progreso(barra, 1);

      const a = document.createElement('img');
      const b = document.createElement('img');
      document.body.append(a, b);
      await m.cruzar(a, b);

      const items = [document.createElement('div'), document.createElement('div')];
      items.forEach((i) => document.body.append(i));
      let cambio = false;
      await m.reordenarConFlip(items, () => (cambio = true));

      const foto = document.createElement('img');
      foto.style.cssText = 'width:40px;height:40px;display:block';
      const destino = document.createElement('button');
      destino.style.cssText = 'width:40px;height:40px';
      document.body.append(foto, destino);
      const antes = document.querySelectorAll('img').length;
      await m.volarAlCarrito(foto, destino);
      return {
        valor: barra.getAttribute('aria-valuenow'),
        completa: barra.classList.contains('barra-progreso-completa'),
        escala: relleno.style.transform,
        a: getComputedStyle(a).opacity,
        b: getComputedStyle(b).opacity,
        cambio,
        copias: document.querySelectorAll('img').length - antes,
      };
    });
    expect(r).toEqual({ valor: '5', completa: true, escala: 'scaleX(1)', a: '0', b: '1', cambio: true, copias: 0 });
  });
});

// Movimiento reducido y GSAP bloqueado a la vez: el respaldo CSS usa solo el fundido corto (sin desplazamiento) y
// todo sigue funcionando.
test.describe('motion.js sin GSAP y con movimiento reducido', () => {
  test.use({ reducedMotion: 'reduce' });
  let errores;
  test.beforeEach(async ({ page }) => {
    errores = await prepararPagina(page, { bloquearVendor: true });
    expect(await page.evaluate(() => window.motion.reducido())).toBe(true);
  });
  test.afterEach(() => {
    expect(errores).toEqual([]);
  });

  test('modal: abre con fundido, atrapa el foco, cierra y devuelve el foco', async ({ page }) => {
    await montarModal(page);
    await conLimite(page, () => window.motion.abrirModal(document.querySelector('#prueba-dialogo')));
    expect(await page.evaluate(() => getComputedStyle(document.querySelector('#prueba-dialogo')).animationName)).toBe(
      'fundido-entra',
    );
    await page.evaluate(() => window.motion.cerrarModal(document.querySelector('#prueba-dialogo')));
    expect(await probarModal(page)).toBe(true);
  });

  test('toast: aparece con fundido, sin desplazamiento', async ({ page }) => {
    await page.evaluate(() => window.motion.toast('Agregado: prueba reducida'));
    const aviso = page.locator('.toasts .toast', { hasText: 'Agregado: prueba reducida' });
    await expect(aviso).toBeVisible();
    expect(await aviso.evaluate((el) => getComputedStyle(el).animationName)).toBe('fundido-entra');
  });

  test('panel, vuelo y entrada del hero: estado final directo y promesas cumplidas', async ({ page }) => {
    const r = await conLimite(page, async () => {
      const m = window.motion;
      const panel = document.createElement('div');
      panel.hidden = true;
      panel.append(Object.assign(document.createElement('div'), { textContent: 'Carrito' }));
      document.body.append(panel);
      await m.abrirPanel(panel);
      const abierto = !panel.hidden;
      await m.cerrarPanel(panel);
      const foto = document.createElement('img');
      document.body.append(foto);
      await m.volarAlCarrito(foto, document.body);
      document.documentElement.classList.add('hero-espera');
      (await m.entradaHero(document.body))();
      return { abierto, cerrado: panel.hidden, espera: document.documentElement.classList.contains('hero-espera') };
    });
    expect(r).toEqual({ abierto: true, cerrado: true, espera: false });
  });
});

test.describe('motion.js con GSAP (control)', () => {
  test('GSAP carga y el modal abre, cierra y devuelve el foco', async ({ page }) => {
    const errores = await prepararPagina(page, { bloquearVendor: false });
    await expect.poll(() => page.evaluate(() => typeof window.gsap?.to)).toBe('function');
    // Con GSAP la caja se anima por estilos en línea, no con la clase de respaldo.
    expect(await probarModal(page)).toBe(false);
    expect(errores).toEqual([]);
  });
});
