// Única puerta a GSAP (DESIGN.md §6). Si /js/vendor/ falla, cada helper usa su versión sin GSAP.
import { CURVA, DURACION } from './motion-valores.js';
import { icono } from './tienda/iconos.js';

export { CURVA, DURACION };

const CONSULTA_REDUCIDO = '(prefers-reduced-motion: reduce)';
const CONDICIONES = { movimiento: '(prefers-reduced-motion: no-preference)', reducido: CONSULTA_REDUCIDO };
// Fundido de la versión reducida (§6.1, regla 5: cortes o fundidos de ≤ 150 ms).
const FUNDIDO_REDUCIDO = 0.15;
// Las salidas duran ~70 % de las entradas (§6.1, regla 3).
const SALIDA = 0.7;
// Panel y hoja inferior: escritorio desde 768 px (TASK-004).
const ESCRITORIO = '(min-width: 768px)';

// `gsap` queda en null mientras carga y si la carga falla; hayGsap() es la comprobación síncrona.
let gsap = null;
const promesaGsap = import('gsap').then(
  (m) => (gsap = m.gsap ?? null),
  () => null,
);
// Espera a GSAP como máximo `ms` (respaldo de tiempo de 1,5 s, §6.1 regla 4). Se cumple con gsap o con null.
const esperarGsap = (ms = 1500) =>
  Promise.race([promesaGsap, new Promise((r) => setTimeout(() => r(null), ms))]).then(() => (hayGsap() ? gsap : null));

const hayGsap = () => typeof gsap?.to === 'function' && typeof gsap?.matchMedia === 'function';
const lista = (objetivo, raiz = document) => {
  if (typeof objetivo === 'string') return [...raiz.querySelectorAll(objetivo)];
  if (objetivo instanceof Element) return [objetivo];
  return Array.from(objetivo ?? []).filter(Boolean);
};

/** Estado actual de prefers-reduced-motion. */
export function reducido() {
  return globalThis.matchMedia?.(CONSULTA_REDUCIDO).matches ?? false;
}

// Corre un efecto de una sola vez dentro de gsap.matchMedia(). Cada rama devuelve una animación (o nada).
// La promesa se cumple al terminar o al interrumpirse; después se sueltan los oyentes del media query sin revertir
// el estado final. Respaldo de tiempo: se cumple igual a la duración total + 250 ms aunque la animación nunca termine
// (pestaña oculta, tween matado sin onInterrupt), para que ningún cierre quede colgado.
function unaVez(conMovimiento, conReducido) {
  if (!hayGsap()) return Promise.resolve();
  return new Promise((resolver) => {
    const mm = gsap.matchMedia();
    let hecho = false;
    let corrio = false;
    let respaldo;
    const terminar = () => {
      if (hecho) return;
      hecho = true;
      clearTimeout(respaldo);
      setTimeout(() => mm.kill(), 0);
      resolver();
    };
    mm.add(CONDICIONES, (ctx) => {
      corrio = true;
      if (hecho) return;
      const anim = (ctx.conditions.reducido ? conReducido : conMovimiento)?.();
      if (!anim || typeof anim.then !== 'function') return terminar();
      anim.eventCallback?.('onInterrupt', terminar);
      anim.then(terminar);
      const espera = Number(anim.totalDuration?.() ?? anim.duration?.()) * 1000 + 250;
      // Una animación infinita (repeat: -1) no lleva respaldo: setTimeout no admite esperas tan largas.
      if (Number.isFinite(espera) && espera < 2 ** 31 - 1) respaldo = setTimeout(terminar, espera);
    });
    // Sin soporte de las consultas (ninguna condición coincide): estado final directo.
    if (!corrio) {
      conReducido?.();
      terminar();
    }
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Plugins diferidos (una sola carga cada uno)
let promesaFlip;
const cargarFlip = () => (promesaFlip ??= import('gsap/Flip').then((m) => m.Flip));
let promesaSplit;
const cargarSplitText = () => (promesaSplit ??= import('gsap/SplitText').then((m) => m.SplitText));
let promesaScroll;
const cargarScrollTrigger = () => (promesaScroll ??= import('gsap/ScrollTrigger').then((m) => m.ScrollTrigger));

// ---------------------------------------------------------------------------------------------------------------
// Hero (§6.4), portado de docs/prototipos/hero.js sin cambiar tiempos ni curvas.

/**
 * Entrada coreografiada del hero. `raiz` contiene .capa, .titulo, .dispositivo, .piso y .pie.
 * Quita la clase `hero-espera` de <html> en ambas versiones. Devuelve la limpieza (revierte SplitText y tweens).
 * Si GSAP no llega en 1,5 s (o falló), el hero queda visible sin entrada.
 */
export async function entradaHero(raiz) {
  const quitarEspera = () => document.documentElement.classList.remove('hero-espera');
  if (!raiz || !(hayGsap() || (await esperarGsap()))) {
    quitarEspera();
    return () => {};
  }
  let SplitText = null;
  if (!reducido()) {
    try {
      SplitText = await cargarSplitText();
    } catch {
      // Sin SplitText el titular entra completo (sin caracteres) y el resto de la timeline sigue igual.
    }
  }
  // SplitText mide líneas: se espera a las fuentes (máx. 700 ms para no frenar el LCP).
  await Promise.race([document.fonts?.ready, new Promise((r) => setTimeout(r, 700))]);

  const mm = gsap.matchMedia();
  mm.add(CONDICIONES, (ctx) => {
    quitarEspera();
    if (ctx.conditions.reducido) return; // Versión reducida: todo visible, sin split.
    const titulo = raiz.querySelector('.titulo');
    const split =
      SplitText && titulo
        ? SplitText.create(titulo, { type: 'lines,words,chars', mask: 'lines', linesClass: 'linea' })
        : null;
    const capas = lista('.capa', raiz);
    const dispositivo = lista('.dispositivo', raiz);
    const piso = lista('.piso', raiz);
    const pie = lista('.pie > *', raiz);
    const tl = gsap.timeline({ defaults: { ease: CURVA.salida } });
    if (capas.length) tl.from(capas, { opacity: 0, duration: 1.4, stagger: 0.08, ease: CURVA.suave }, 0);
    if (split) tl.from(split.chars, { yPercent: 110, duration: DURACION.entrada, stagger: 0.022 }, 0.1);
    else if (titulo) tl.from(titulo, { autoAlpha: 0, duration: DURACION.entrada, ease: CURVA.suave }, 0.1);
    if (dispositivo.length) tl.from(dispositivo, { y: 70, scale: 0.94, autoAlpha: 0, duration: DURACION.larga }, 0.32);
    if (piso.length) tl.from(piso, { scaleX: 0.4, autoAlpha: 0, duration: DURACION.larga }, 0.4);
    if (pie.length) tl.from(pie, { y: 18, autoAlpha: 0, duration: 0.6, stagger: 0.07, ease: CURVA.suave }, 0.72);
    return () => split?.revert();
  });
  return () => mm.revert();
}

/**
 * Bucle de la neblina: cada capa deriva en x/y y respira en opacidad. Se pausa con el hero fuera de pantalla y con
 * la pestaña oculta. En reducido queda quieta a opacity .75. Devuelve la limpieza. Si GSAP aún no cargó, el bucle
 * arranca cuando llegue (salvo que ya se haya limpiado); si nunca llega, la neblina queda quieta.
 */
export function neblina(raiz) {
  if (!raiz) return () => {};
  if (hayGsap()) return iniciarNeblina(raiz);
  let limpiar = null;
  let cancelado = false;
  promesaGsap.then(() => {
    if (!cancelado && hayGsap()) limpiar = iniciarNeblina(raiz);
  });
  return () => {
    cancelado = true;
    limpiar?.();
  };
}

function iniciarNeblina(raiz) {
  let tweens = [];
  let enPantalla = true;
  let pausadaPorUsuario = false;
  const aplicarPausa = () => {
    const pausar = !enPantalla || document.hidden || pausadaPorUsuario;
    tweens.forEach((t) => t.paused(pausar));
  };
  const alPausarNeblina = (e) => {
    pausadaPorUsuario = Boolean(e.detail?.pausada);
    aplicarPausa();
  };
  raiz.addEventListener('neblina:pausa', alPausarNeblina);
  const mm = gsap.matchMedia();
  mm.add(CONDICIONES, (ctx) => {
    const capas = lista('.capa', raiz);
    if (ctx.conditions.reducido) {
      gsap.set(capas, { opacity: 0.75 });
      return;
    }
    tweens = capas.map((capa, i) =>
      gsap.to(capa, {
        xPercent: i % 2 ? -9 : 9,
        yPercent: i % 2 ? 6 : -5,
        scaleX: 1.08,
        opacity: 0.55,
        duration: 16 + i * 4.5,
        ease: CURVA.vaiven,
        repeat: -1,
        yoyo: true,
        delay: -i * 3,
      }),
    );
    aplicarPausa();
    return () => {
      tweens = [];
    };
  });
  const observador =
    typeof IntersectionObserver === 'function'
      ? new IntersectionObserver((entradas) => {
          enPantalla = entradas.some((e) => e.isIntersecting);
          aplicarPausa();
        })
      : null;
  observador?.observe(raiz);
  document.addEventListener('visibilitychange', aplicarPausa);
  return () => {
    observador?.disconnect();
    document.removeEventListener('visibilitychange', aplicarPausa);
    raiz.removeEventListener('neblina:pausa', alPausarNeblina);
    mm.revert();
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Vuelo al carrito

// Rebote del contador al sumar: scale 1 → 1,25 → 1 en 0,35 s.
function rebotarContador(destino) {
  const contador = destino?.querySelector?.('[data-contador]');
  if (!contador) return;
  unaVez(
    () =>
      gsap
        .timeline()
        .to(contador, { scale: 1.25, duration: 0.12, ease: CURVA.suave })
        .to(contador, { scale: 1, duration: 0.23, ease: CURVA.rebote }),
    null,
  );
}

/**
 * Copia la foto (`position: fixed`) desde su sitio hasta `destino` (el botón del carrito) animando solo x, y y
 * scale (sin Flip: Flip.fit escribe top/left/margin en línea), y se desvanece en el último 30 %. Al llegar rebota
 * el `[data-contador]` del destino. En reducido o sin GSAP no vuela (no crea la copia) y se cumple de inmediato; si no,
 * al aterrizar.
 */
export async function volarAlCarrito(img, destino) {
  if (!img || !destino || !hayGsap() || reducido()) return;
  const origen = img.getBoundingClientRect();
  const meta = destino.getBoundingClientRect();
  if (!origen.width || !origen.height || !meta.width || !meta.height) return;
  const copia = img.cloneNode(false);
  copia.removeAttribute('id');
  copia.removeAttribute('srcset');
  copia.removeAttribute('sizes');
  copia.removeAttribute('loading');
  copia.alt = '';
  copia.setAttribute('aria-hidden', 'true');
  copia.classList.add('vuelo-copia');
  // Posición de partida fijada UNA vez (no se anima): justo encima de la foto original.
  copia.style.cssText = [
    'position: fixed',
    'z-index: 1000',
    'margin: 0',
    'pointer-events: none',
    `top: ${origen.top}px`,
    `left: ${origen.left}px`,
    `width: ${origen.width}px`,
    `height: ${origen.height}px`,
    'transform-origin: 0 0',
  ].join(';');
  document.body.append(copia);

  // Solo transform: con origen en la esquina, el centro de la copia escalada cae en el centro del destino.
  const escala = Math.min(meta.width / origen.width, meta.height / origen.height);
  const dx = meta.left + meta.width / 2 - (origen.left + (origen.width * escala) / 2);
  const dy = meta.top + meta.height / 2 - (origen.top + (origen.height * escala) / 2);
  await unaVez(
    () =>
      gsap
        .timeline()
        .to(copia, { x: dx, y: dy, scale: escala, duration: DURACION.vuelo, ease: CURVA.salida }, 0)
        .to(copia, { autoAlpha: 0, duration: DURACION.vuelo * 0.3, ease: CURVA.sale }, DURACION.vuelo * 0.7),
    () => copia.remove(),
  );
  copia.remove();
  rebotarContador(destino);
}

// ---------------------------------------------------------------------------------------------------------------
// Filtros del catálogo

/**
 * Reordena con Flip: captura `items`, llama `cambiar()` (filtra o reordena el DOM) y anima del estado anterior al
 * nuevo. Los que entran: autoAlpha 0→1 y scale .96→1; los que salen: autoAlpha → 0. En reducido: corte directo.
 */
export async function reordenarConFlip(items, cambiar) {
  const elementos = lista(items);
  if (!hayGsap() || reducido() || !elementos.length) return void cambiar();
  let Flip;
  try {
    Flip = await cargarFlip();
  } catch {
    return void cambiar();
  }
  const estado = Flip.getState(elementos);
  cambiar();
  await unaVez(
    () =>
      Flip.from(estado, {
        duration: DURACION.media,
        ease: CURVA.cambio,
        absolute: true,
        onEnter: (entran) =>
          gsap.fromTo(
            entran,
            { autoAlpha: 0, scale: 0.96 },
            { autoAlpha: 1, scale: 1, duration: DURACION.media, ease: CURVA.cambio },
          ),
        onLeave: (salen) => gsap.to(salen, { autoAlpha: 0, duration: DURACION.rapida, ease: CURVA.sale }),
      }),
    null,
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Panel del carrito (escritorio) y hoja inferior (móvil)

// Partes del panel: la caja que se desliza (`[data-panel-caja]` o el propio panel) y el fondo opcional
// (`[data-panel-fondo]`). Si el panel es un <dialog> se abre con showModal(); si no, con el atributo hidden.
function partesPanel(panel) {
  return {
    caja: panel.querySelector('[data-panel-caja]') ?? panel,
    fondo: panel.querySelector('[data-panel-fondo]'),
  };
}

/** Abre el panel: escritorio xPercent 100→0, móvil yPercent 100→0 (`panel`, `salida`); fondo autoAlpha 0→1. */
export function abrirPanel(panel) {
  if (!panel) return Promise.resolve();
  const { caja, fondo } = partesPanel(panel);
  if (panel instanceof HTMLDialogElement) {
    if (!panel.open) panel.showModal();
  } else panel.hidden = false;
  panel.dataset.abierto = 'true';
  if (!hayGsap()) return Promise.resolve();
  gsap.killTweensOf([caja, fondo].filter(Boolean));
  const escritorio = globalThis.matchMedia?.(ESCRITORIO).matches ?? true;
  return unaVez(
    () => {
      const tl = gsap.timeline();
      tl.fromTo(
        caja,
        { xPercent: escritorio ? 100 : 0, yPercent: escritorio ? 0 : 100, autoAlpha: 1 },
        { xPercent: 0, yPercent: 0, autoAlpha: 1, duration: DURACION.panel, ease: CURVA.salida },
        0,
      );
      if (fondo) tl.fromTo(fondo, { autoAlpha: 0 }, { autoAlpha: 1, duration: DURACION.panel, ease: CURVA.suave }, 0);
      return tl;
    },
    () => {
      gsap.set(caja, { xPercent: 0, yPercent: 0 });
      return gsap.fromTo(
        [caja, fondo].filter(Boolean),
        { autoAlpha: 0 },
        { autoAlpha: 1, duration: FUNDIDO_REDUCIDO, ease: 'none' },
      );
    },
  );
}

/** Cierra el panel (`sale`, 0,3 s) y lo oculta al terminar. */
export async function cerrarPanel(panel) {
  if (!panel) return;
  const { caja, fondo } = partesPanel(panel);
  const ocultar = () => {
    delete panel.dataset.abierto;
    if (panel instanceof HTMLDialogElement) panel.close();
    else panel.hidden = true;
  };
  if (!hayGsap()) return ocultar();
  gsap.killTweensOf([caja, fondo].filter(Boolean));
  const escritorio = globalThis.matchMedia?.(ESCRITORIO).matches ?? true;
  await unaVez(
    () => {
      const tl = gsap.timeline();
      tl.to(caja, { [escritorio ? 'xPercent' : 'yPercent']: 100, duration: 0.3, ease: CURVA.sale }, 0);
      if (fondo) tl.to(fondo, { autoAlpha: 0, duration: 0.3, ease: CURVA.sale }, 0);
      return tl;
    },
    () => gsap.to([caja, fondo].filter(Boolean), { autoAlpha: 0, duration: FUNDIDO_REDUCIDO, ease: 'none' }),
  );
  ocultar();
}

// ---------------------------------------------------------------------------------------------------------------
// Toast

const MAX_TOASTS = 2;
const VIDA_TOAST = { info: 3.2, exito: 3.2, error: 6 };
const ICONO_TOAST = { info: null, exito: 'check', error: 'alerta' };
let contenedorToasts;

function contenedor() {
  if (contenedorToasts?.isConnected) return contenedorToasts;
  contenedorToasts = document.createElement('div');
  contenedorToasts.className = 'toasts';
  contenedorToasts.setAttribute('role', 'status');
  contenedorToasts.setAttribute('aria-live', 'polite');
  document.body.append(contenedorToasts);
  return contenedorToasts;
}

// Salida del toast: autoAlpha → 0, y 8 (`rapida`, `sale`); en reducido, fundido corto. Sin GSAP, clase CSS.
function sacarToast(el) {
  if (!el.isConnected || el.dataset.saliendo) return;
  el.dataset.saliendo = 'true';
  clearTimeout(Number(el.dataset.temporizador));
  if (!hayGsap()) {
    el.classList.add('toast-css-sale');
    setTimeout(() => el.remove(), DURACION.rapida * 1000 + 50);
    return;
  }
  gsap.killTweensOf(el);
  unaVez(
    () => gsap.to(el, { autoAlpha: 0, y: 8, duration: DURACION.rapida, ease: CURVA.sale }),
    () => gsap.to(el, { autoAlpha: 0, duration: FUNDIDO_REDUCIDO, ease: 'none' }),
  ).then(() => el.remove());
}

/** Aviso breve abajo (centro en móvil, derecha en escritorio). Máximo 2 visibles; 3,2 s (6 s si es error). */
export function toast(texto, { tipo = 'info' } = {}) {
  if (!(tipo in VIDA_TOAST)) tipo = 'info';
  const caja = contenedor();
  const vivos = [...caja.children].filter((t) => !t.dataset.saliendo);
  vivos.slice(0, Math.max(0, vivos.length - MAX_TOASTS + 1)).forEach(sacarToast);

  const el = document.createElement('div');
  el.className = 'toast';
  el.dataset.tipo = tipo;
  if (ICONO_TOAST[tipo]) el.append(icono(ICONO_TOAST[tipo]));
  const mensaje = document.createElement('span');
  mensaje.className = 'toast-texto';
  mensaje.textContent = String(texto);
  el.append(mensaje);
  caja.append(el);

  if (hayGsap()) {
    unaVez(
      () =>
        gsap.fromTo(el, { y: 16, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: DURACION.base, ease: CURVA.suave }),
      () => gsap.fromTo(el, { autoAlpha: 0 }, { autoAlpha: 1, duration: FUNDIDO_REDUCIDO, ease: 'none' }),
    );
  } else el.classList.add('toast-css');
  el.dataset.temporizador = String(setTimeout(() => sacarToast(el), VIDA_TOAST[tipo] * 1000));
}

// ---------------------------------------------------------------------------------------------------------------
// Modal sobre <dialog> nativo

const disparadores = new WeakMap();
const preparados = new WeakSet();
const cerrandoAdrede = new WeakSet();

// Oyentes que se instalan una sola vez por diálogo: Esc cierra con animación (salvo data-obligatorio) y el foco
// vuelve al disparador aunque el diálogo se cierre de forma nativa (form method="dialog").
function prepararDialogo(dialogo) {
  if (preparados.has(dialogo)) return;
  preparados.add(dialogo);
  dialogo.addEventListener('cancel', (e) => {
    e.preventDefault();
    if (!dialogo.hasAttribute('data-obligatorio')) cerrarModal(dialogo);
  });
  dialogo.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && dialogo.hasAttribute('data-obligatorio')) e.preventDefault();
  });
  dialogo.addEventListener('close', () => {
    // Un diálogo obligatorio (verificación de edad) que el navegador cerró por su cuenta se vuelve a abrir.
    if (dialogo.hasAttribute('data-obligatorio') && !cerrandoAdrede.has(dialogo)) {
      dialogo.showModal();
      return;
    }
    cerrandoAdrede.delete(dialogo);
    dialogo.removeAttribute('data-cerrando');
    dialogo.classList.remove('modal-css');
    devolverFoco(dialogo);
  });
}

function devolverFoco(dialogo) {
  const disparador = disparadores.get(dialogo);
  disparadores.delete(dialogo);
  if (disparador?.isConnected && document.activeElement !== disparador) disparador.focus?.();
}

/**
 * Abre un <dialog> con showModal() (foco atrapado por el navegador). Caja: y 24→0, scale .98→1, autoAlpha (`media`,
 * `suave`); el fondo (::backdrop) se funde por CSS. Esc cierra salvo con `data-obligatorio`.
 */
export function abrirModal(dialogo) {
  if (!dialogo) return Promise.resolve();
  prepararDialogo(dialogo);
  if (dialogo.open) return Promise.resolve();
  const activo = document.activeElement;
  if (activo && activo !== document.body) disparadores.set(dialogo, activo);
  dialogo.removeAttribute('data-cerrando');
  dialogo.showModal();
  if (!hayGsap()) {
    dialogo.classList.add('modal-css');
    return Promise.resolve();
  }
  gsap.killTweensOf(dialogo);
  return unaVez(
    () =>
      gsap.fromTo(
        dialogo,
        { y: 24, scale: 0.98, autoAlpha: 0 },
        { y: 0, scale: 1, autoAlpha: 1, duration: DURACION.media, ease: CURVA.suave },
      ),
    () => gsap.fromTo(dialogo, { autoAlpha: 0 }, { autoAlpha: 1, duration: FUNDIDO_REDUCIDO, ease: 'none' }),
  );
}

/** Cierra el diálogo con animación y devuelve el foco al disparador. */
export async function cerrarModal(dialogo) {
  if (!dialogo?.open) return;
  prepararDialogo(dialogo);
  dialogo.setAttribute('data-cerrando', 'true');
  if (hayGsap()) {
    gsap.killTweensOf(dialogo);
    await unaVez(
      () =>
        gsap.to(dialogo, {
          y: 16,
          scale: 0.98,
          autoAlpha: 0,
          duration: DURACION.media * SALIDA,
          ease: CURVA.sale,
        }),
      () => gsap.to(dialogo, { autoAlpha: 0, duration: FUNDIDO_REDUCIDO, ease: 'none' }),
    );
    gsap.set(dialogo, { clearProps: 'transform,opacity,visibility' });
  }
  cerrandoAdrede.add(dialogo);
  if (dialogo.open) dialogo.close();
}

// ---------------------------------------------------------------------------------------------------------------
// Barra de progreso (Compra 5+) y fundido cruzado de fotos

/**
 * Lleva el relleno (`.barra-progreso-relleno`) a `valor` (0..1) con scaleX (`media`, `cambio`) y actualiza
 * `aria-valuenow` en la escala de `aria-valuemax` (100 si no tiene). Al llegar a 1 agrega `.barra-progreso-completa`.
 */
export function progreso(barra, valor) {
  if (!barra) return;
  const v = Math.min(1, Math.max(0, Number(valor) || 0));
  const max = Number(barra.getAttribute('aria-valuemax')) || 100;
  const min = Number(barra.getAttribute('aria-valuemin')) || 0;
  barra.setAttribute('aria-valuenow', String(Math.round(min + v * (max - min))));
  barra.classList.toggle('barra-progreso-completa', v >= 1);
  const relleno = barra.querySelector('.barra-progreso-relleno');
  if (!relleno) return;
  if (!hayGsap()) {
    relleno.style.transform = `scaleX(${v})`;
    return;
  }
  gsap.killTweensOf(relleno);
  unaVez(
    () => gsap.to(relleno, { scaleX: v, duration: DURACION.media, ease: CURVA.cambio }),
    () => gsap.set(relleno, { scaleX: v }),
  );
}

/** Fundido cruzado de opacidad de `a` (sale) a `b` (entra), `base`. En reducido: corte directo. */
export function cruzar(a, b) {
  if (!a || !b) return Promise.resolve();
  if (!hayGsap()) {
    a.style.opacity = '0';
    a.style.visibility = 'hidden';
    b.style.opacity = '1';
    b.style.visibility = 'visible';
    return Promise.resolve();
  }
  gsap.killTweensOf([a, b]);
  return unaVez(
    () =>
      gsap
        .timeline()
        .to(a, { autoAlpha: 0, duration: DURACION.base, ease: CURVA.suave }, 0)
        .to(b, { autoAlpha: 1, duration: DURACION.base, ease: CURVA.suave }, 0),
    () => {
      gsap.set(a, { autoAlpha: 0 });
      gsap.set(b, { autoAlpha: 1 });
    },
  );
}

/**
 * Cambio de producto del hero: la foto sale entre neblina, `aplicar()` cambia datos y color con todo apagado (nunca
 * se anima el color, DESIGN.md §7) y entra la siguiente. En reducido o sin GSAP, corte directo.
 */
export async function cambioHero({ sale, entra, color, velo, texto, aplicar } = {}) {
  let aplicado = false;
  const aplicarUnaVez = () => {
    if (aplicado) return;
    aplicado = true;
    aplicar?.();
  };
  if (!hayGsap()) {
    if (sale && entra) {
      sale.style.opacity = '0';
      sale.style.visibility = 'hidden';
      entra.style.opacity = '1';
      entra.style.visibility = 'visible';
    }
    return aplicarUnaVez();
  }
  const piezas = lista(texto);
  gsap.killTweensOf([sale, entra, color, velo, ...piezas].filter(Boolean));
  await unaVez(
    () => {
      const t = DURACION.base;
      const tl = gsap.timeline();
      if (sale) tl.to(sale, { autoAlpha: 0, y: -14, scale: 0.94, duration: t, ease: CURVA.sale }, 0);
      if (color) tl.to(color, { autoAlpha: 0, duration: t, ease: CURVA.sale }, 0);
      if (velo) tl.fromTo(velo, { autoAlpha: 0 }, { autoAlpha: 1, duration: t, ease: CURVA.suave }, 0);
      if (piezas.length) tl.to(piezas, { autoAlpha: 0, duration: DURACION.rapida, ease: CURVA.sale }, 0);
      tl.call(aplicarUnaVez, null, t);
      if (entra) {
        // Se hace visible cuando aún es más pequeña que la primera foto: así una foto rotada nunca se registra como LCP.
        tl.set(entra, { autoAlpha: 0, y: 18, scale: 0.86 }, t);
        tl.to(entra, { autoAlpha: 1, duration: DURACION.rapida, ease: 'none' }, t);
        tl.to(entra, { y: 0, scale: 1, duration: DURACION.panel, ease: CURVA.suave }, t + DURACION.rapida / 2);
      }
      if (color) tl.to(color, { autoAlpha: 1, duration: DURACION.panel, ease: CURVA.suave }, t);
      if (velo) tl.to(velo, { autoAlpha: 0, duration: DURACION.panel, ease: CURVA.suave }, t);
      if (piezas.length) tl.to(piezas, { autoAlpha: 1, duration: DURACION.base, ease: CURVA.suave }, t);
      return tl;
    },
    () => {
      if (sale) gsap.set(sale, { autoAlpha: 0 });
      if (entra) gsap.set(entra, { autoAlpha: 1 });
      aplicarUnaVez();
    },
  );
  aplicarUnaVez();
}

// ---------------------------------------------------------------------------------------------------------------
// ScrollTrigger: un solo momento, en el inicio (§6.5)

const MOMENTOS = {
  // El hero cede el paso: el dispositivo sube a media velocidad (yPercent → −12) y la neblina se apaga a .3.
  hero(raiz) {
    const disparo = { trigger: raiz, start: 'top top', end: 'bottom top', scrub: 0.6 };
    const tl = gsap.timeline({ scrollTrigger: disparo });
    const dispositivo = lista('.dispositivo', raiz);
    const neblinas = lista('.neblina', raiz);
    if (dispositivo.length) tl.to(dispositivo, { yPercent: -12, ease: 'none' }, 0);
    if (neblinas.length) tl.fromTo(neblinas, { autoAlpha: 1 }, { autoAlpha: 0.3, ease: 'none' }, 0);
  },
};

/**
 * Crea el momento con ScrollTrigger del hero. En reducido no existen y el contenido queda
 * en su estado final. Devuelve la limpieza (revierte tweens y elimina los ScrollTriggers).
 */
export async function momentoScroll(nombre, raiz) {
  if (!(nombre in MOMENTOS)) throw new Error(`Momento de scroll desconocido: ${nombre}`);
  // Sin GSAP a tiempo (1,5 s) no hay momento: el contenido queda en su estado natural.
  if (!raiz || !(hayGsap() || (await esperarGsap()))) return () => {};
  let listo = false;
  // ScrollTrigger solo se pide si hay movimiento (en reducido no hace falta).
  const cargar = () =>
    cargarScrollTrigger().then(
      () => (listo = true),
      () => false,
    );
  if (!reducido()) await cargar();
  const mm = gsap.matchMedia();
  mm.add(CONDICIONES, (ctx) => {
    if (ctx.conditions.reducido) return;
    if (listo) return void MOMENTOS[nombre](raiz);
    // Se pasó de reducido a movimiento: se carga ScrollTrigger y el momento se agrega a este mismo contexto.
    let vivo = true;
    cargar().then((ok) => ok && vivo && ctx.add(() => MOMENTOS[nombre](raiz)));
    return () => {
      vivo = false;
    };
  });
  return () => mm.revert();
}
