// Capturas del prototipo del hero (escritorio 1440, móvil 375, con y sin movimiento reducido,
// y 3 cuadros de la entrada). Los prototipos no se publican (netlify dev sirve dist/): se sirven con un
// servidor estático desde la raíz del repo:  python3 -m http.server 8790  y luego  node docs/prototipos/capturar.mjs
// Guarda PNG y los pasa a WebP con ffmpeg si está instalado. Referencia: hero-b (el prototipo A se retiró del repo).
import { chromium } from '@playwright/test';
import process from 'node:process';
import { execFileSync } from 'node:child_process';
import { readdirSync, rmSync } from 'node:fs';
const base = process.env.PROTOTIPOS_URL || 'http://127.0.0.1:8790/docs/prototipos/';
const out = 'docs/prototipos/capturas/';
const vistas = { escritorio: { width: 1440, height: 900 }, movil: { width: 375, height: 812 } };
const browser = await chromium.launch();
const errores = [];
for (const h of ['b'])
  for (const [nv, vp] of Object.entries(vistas))
    for (const reducido of [false, true]) {
      const ctx = await browser.newContext({
        viewport: vp,
        deviceScaleFactor: 1,
        reducedMotion: reducido ? 'reduce' : 'no-preference',
      });
      const page = await ctx.newPage();
      page.on('pageerror', (e) => errores.push(`${h}/${nv}: ${e.message}`));
      page.on('console', (m) => m.type() === 'error' && errores.push(`${h}/${nv}: ${m.text()}`));
      await page.goto(base + `hero-${h}.html`);
      await page.addStyleTag({ content: '.proto{display:none!important}' });
      if (!reducido && nv === 'escritorio') {
        for (const t of [250, 600, 1000]) {
          await page.waitForTimeout(t === 250 ? 250 : t === 600 ? 350 : 400);
          await page.screenshot({ path: `${out}hero-${h}-entrada-${t}ms.png` });
        }
      }
      await page.waitForTimeout(2600);
      const nombre = `hero-${h}-${nv}${reducido ? '-reducido' : ''}.png`;
      await page.screenshot({ path: out + nombre });
      if (!reducido && nv === 'escritorio') {
        const lcp = await page.evaluate(
          () =>
            new Promise((r) =>
              new PerformanceObserver((l) => {
                const e = l.getEntries().at(-1);
                r({ t: Math.round(e.startTime), el: e.element?.className || e.element?.tagName });
              }).observe({ type: 'largest-contentful-paint', buffered: true }),
            ),
        );
        console.log('LCP', h, JSON.stringify(lcp));
      }
      const ancho = await page.evaluate(() => document.documentElement.scrollWidth);
      console.log(nombre, 'scrollWidth', ancho);
      await ctx.close();
    }
await browser.close();
for (const f of readdirSync(out).filter((n) => n.endsWith('.png'))) {
  try {
    execFileSync('ffmpeg', [
      '-loglevel',
      'error',
      '-y',
      '-i',
      out + f,
      '-c:v',
      'libwebp',
      '-quality',
      '82',
      out + f.replace(/\.png$/, '.webp'),
    ]);
    rmSync(out + f);
  } catch {
    console.log('sin ffmpeg: queda', f);
  }
}
console.log('errores:', errores.length ? errores : 'ninguno');
