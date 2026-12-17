// Rotación del hero (idea A + B). Solo corre con movimiento: con reduced motion, sin GSAP o con ahorro de datos el
// producto queda fijo y hay póster en lugar de video. Los controles siguen disponibles y cambian con corte directo.
import { icono } from './iconos.js';
import { visualProducto } from './productos-visual.js';
import { $ } from './ui.js';
import { cambiarProductoHero, productoHero } from './inicio-hero.js';

const INTERVALO_MS = 4500;
const ANTICIPO_MS = 900;
const ARRASTRE_PX = 40;

const sinMovimiento = () =>
  matchMedia('(prefers-reduced-motion: reduce)').matches || !window.gsap || navigator.connection?.saveData === true;

function precargar(p) {
  const foto = visualProducto(p).foto;
  if (!foto) return;
  const img = new Image();
  img.src = foto;
  img.decode?.().catch(() => {});
}

// Inserta el video (o solo el póster) con su tinte. Devuelve el <video> o null.
function montarHumo(glow, conVideo) {
  const base = '/assets/video/neblina-' + (matchMedia('(max-aspect-ratio: 1/1)').matches ? '9x16' : '16x9');
  const humo = document.createElement('div');
  humo.className = 'humo';
  const tinte = document.createElement('div');
  tinte.className = 'humo-tinte';
  if (!conVideo) {
    const poster = new Image();
    poster.className = 'humo-medio';
    poster.alt = '';
    poster.src = base + '.webp';
    humo.append(poster, tinte);
    glow.prepend(humo);
    return null;
  }
  const video = document.createElement('video');
  video.className = 'humo-medio';
  video.muted = true;
  video.loop = true;
  video.playsInline = true;
  video.setAttribute('muted', '');
  video.setAttribute('playsinline', '');
  video.poster = base + '.webp';
  for (const [ext, tipo] of [
    ['webm', 'video/webm'],
    ['mp4', 'video/mp4'],
  ]) {
    const fuente = document.createElement('source');
    fuente.src = base + '.' + ext;
    fuente.type = tipo;
    video.append(fuente);
  }
  humo.append(video, tinte);
  glow.prepend(humo);
  video.play().catch(() => {});
  return video;
}

function botonControl(clase, nombreIcono, etiqueta, alClic) {
  const boton = document.createElement('button');
  boton.type = 'button';
  boton.className = 'boton boton-icono hero-control ' + clase;
  boton.setAttribute('aria-label', etiqueta);
  boton.append(icono(nombreIcono));
  boton.addEventListener('click', alClic);
  return boton;
}

/** Arranca la rotación con las referencias con stock. Devuelve `{ actualizar }`, o null si falta el hero. */
export function iniciarRotacion(referenciasIniciales) {
  const raiz = $('.escaparate');
  const dispositivo = raiz && $('.dispositivo', raiz);
  const glow = raiz && $('.neblina-glow', raiz);
  if (!raiz || !dispositivo || !glow) return null;

  const quieto = sinMovimiento();
  const video = montarHumo(glow, !quieto);
  const pausas = new Set();
  let referencias = referenciasIniciales;
  let indice = 0;
  let temporizador = 0;
  let anticipo = 0;
  let cambiando = false;
  let controles = null;
  let inicioArrastre = null;
  let pausadoPorUsuario = false;

  const detener = () => {
    clearTimeout(temporizador);
    clearTimeout(anticipo);
  };
  function programar() {
    detener();
    if (quieto || referencias.length < 2 || pausas.size || document.hidden) return;
    const siguiente = referencias[(indice + 1) % referencias.length];
    anticipo = setTimeout(() => precargar(siguiente), INTERVALO_MS - ANTICIPO_MS);
    temporizador = setTimeout(() => {
      // Un arrastre en curso o un diálogo abierto aplazan el cambio, sin detener el video.
      if (inicioArrastre !== null || document.querySelector('dialog[open]')) programar();
      else ir(indice + 1);
    }, INTERVALO_MS);
  }
  async function ir(destino) {
    if (cambiando || referencias.length < 2) return;
    cambiando = true;
    detener();
    indice = (destino + referencias.length) % referencias.length;
    await cambiarProductoHero(referencias[indice]).catch(() => {});
    cambiando = false;
    programar();
  }
  const pausar = (motivo) => {
    pausas.add(motivo);
    detener();
    video?.pause();
  };
  const reanudar = (motivo) => {
    pausas.delete(motivo);
    if (pausas.size || document.hidden) return;
    video?.play().catch(() => {});
    programar();
  };
  function pintarBotonPausa(boton) {
    boton.setAttribute('aria-pressed', String(pausadoPorUsuario));
    boton.replaceChildren(icono(pausadoPorUsuario ? 'reproducir' : 'pausa'));
  }
  // Pausa de la persona (WCAG 2.2.2): rotación, video y neblina quedan quietos hasta que la reanude.
  function alternarPausaUsuario(boton) {
    pausadoPorUsuario = !pausadoPorUsuario;
    if (pausadoPorUsuario) pausar('usuario');
    else reanudar('usuario');
    raiz.dispatchEvent(new CustomEvent('neblina:pausa', { detail: { pausada: pausadoPorUsuario } }));
    pintarBotonPausa(boton);
  }

  function pintarControles() {
    // Al repintar se pierde el foco: la pausa por foco no debe quedar colgada.
    if (pausas.has('foco')) reanudar('foco');
    controles?.remove();
    controles = null;
    const conNavegacion = referencias.length >= 2;
    // Sin movimiento no hay nada que pausar; el botón aparece aunque haya una sola referencia, porque el video sigue.
    if (!conNavegacion && quieto) return;
    controles = document.createElement('div');
    controles.className = 'hero-controles';
    controles.setAttribute('role', 'group');
    controles.setAttribute('aria-label', 'Controles del producto destacado');
    if (conNavegacion) {
      controles.append(
        botonControl('hero-control-anterior', 'anterior', 'Producto anterior', () => ir(indice - 1)),
        botonControl('hero-control-siguiente', 'siguiente', 'Producto siguiente', () => ir(indice + 1)),
      );
      controles.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        ir(indice + (e.key === 'ArrowRight' ? 1 : -1));
      });
    }
    if (!quieto) {
      const botonPausa = botonControl('hero-control-pausa', 'pausa', 'Pausar la animación', (e) =>
        alternarPausaUsuario(e.currentTarget),
      );
      pintarBotonPausa(botonPausa);
      controles.append(botonPausa);
    }
    dispositivo.append(controles);
  }

  // Solo el foco de teclado en los controles pausa: un clic con el mouse no.
  const enControles = (el) => el instanceof Element && el.closest('.hero-controles');
  raiz.addEventListener('focusin', (e) => {
    if (enControles(e.target) && e.target.matches(':focus-visible')) pausar('foco');
  });
  raiz.addEventListener('focusout', (e) => {
    if (pausas.has('foco') && !enControles(e.relatedTarget)) reanudar('foco');
  });
  document.addEventListener('visibilitychange', () => (document.hidden ? pausar('oculta') : reanudar('oculta')));
  new IntersectionObserver(([e]) => (e.isIntersecting ? reanudar('fuera') : pausar('fuera'))).observe(raiz);

  dispositivo.addEventListener('pointerdown', (e) => {
    inicioArrastre = e.target.closest('.hero-control') ? null : e.clientX;
  });
  window.addEventListener('pointercancel', () => (inicioArrastre = null));
  window.addEventListener('pointerup', (e) => {
    if (inicioArrastre === null) return;
    const distancia = e.clientX - inicioArrastre;
    inicioArrastre = null;
    if (Math.abs(distancia) >= ARRASTRE_PX) ir(indice + (distancia < 0 ? 1 : -1));
  });

  function actualizar(nuevas) {
    // Repintar quita el foco a quien navega con teclado: solo se hace si cambian los controles que deben existir.
    const habiaNavegacion = referencias.length >= 2;
    const hayNavegacion = nuevas.length >= 2;
    referencias = nuevas;
    indice = Math.max(0, nuevas.indexOf(productoHero()));
    if (!controles || habiaNavegacion !== hayNavegacion) pintarControles();
    programar();
  }
  actualizar(referencias);
  return { actualizar };
}
