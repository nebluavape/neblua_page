# Reglas de GSAP (destiladas de gsap-skills para este proyecto)

Carga esta regla si tu tarea anima algo. La referencia de código es `js/motion.js`. Fuente de verdad del movimiento: `DESIGN.md` §6.

1. Nunca importes GSAP directo ni desde CDN. Toda animación pasa por los helpers de `js/motion.js`; si falta uno, BLOQUEADO (no lo inventes en tu archivo).
2. Dentro de `js/motion.js`, GSAP se pide solo por el importmap y siempre con `import()`: `gsap` con un `import()` protegido al evaluar el módulo (si falla, cada helper usa su respaldo CSS) y `'gsap/SplitText'`, `'gsap/Flip'`, `'gsap/ScrollTrigger'` con `import()` dentro del helper que los usa. Fuera del inicio, las páginas piden `motion.js` con `movimiento()` de `js/tienda/movimiento.js` (respaldo sin animación a 400 ms).
3. Anima solo `x`, `y`, `xPercent`, `yPercent`, `scale`, `scaleX`, `scaleY`, `rotation` y `autoAlpha`/`opacity`. Nunca `width`, `height`, `top`, `left`, `margin`, `padding`, colores ni filtros.
4. Usa `autoAlpha` (no `opacity`) cuando algo aparece o desaparece: a 0 también oculta y quita los clics.
5. Curvas y duraciones solo por nombre: `CURVA.salida|suave|sale|cambio|vaiven|rebote` y `DURACION.*`. Prohibido escribir `'power2.out'` o `0.4` sueltos fuera de `motion.js`.
6. Todo efecto se registra dentro de `gsap.matchMedia()` con las condiciones `movimiento` / `reducido`. En `reducido`: duración 0 o sin animar, y el contenido final visible.
7. El contenido es visible por defecto en HTML y CSS. Anima con `gsap.from()` desde un estado oculto; nunca dejes algo oculto en CSS esperando a GSAP sin un respaldo de tiempo.
8. Secuencias de más de un paso: `gsap.timeline()` con el parámetro de posición. Nada de encadenar con `delay`.
9. Limpieza: cada helper devuelve una función o la animación; mata tweens, revierte SplitText y elimina ScrollTriggers al cerrar o salir. No dejes animaciones infinitas fuera de pantalla.
10. SplitText: `SplitText.create(el, { type: 'lines,words,chars', mask: 'lines' })` (con `words` para no partir palabras), después de `document.fonts.ready` (máx. 700 ms). Deja `aria` por defecto (`auto`).
11. Flip: `const estado = Flip.getState(items)` → cambia el DOM → `Flip.from(estado, { duration: DURACION.media, ease: CURVA.cambio, absolute: true, onEnter, onLeave })`.
12. ScrollTrigger: solo el momento de `DESIGN.md` §6.5, con `scrub`; prohibido usarlo para revelar secciones al hacer scroll.
13. `will-change` solo en CSS de elementos que animan de forma continua (capas de la neblina). No uses `force3D` ni `will-change` "por si acaso".
14. Hover y presión de botones son CSS (`transition`), no GSAP.
15. Prohibido `alert()`, `confirm()` y `prompt()`: usa `toast()` y `abrirModal()` de `js/motion.js`.
