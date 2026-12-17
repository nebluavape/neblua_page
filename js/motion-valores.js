// Curvas y duraciones del movimiento (DESIGN.md §6.2 y §6.3). Sin imports para poder probarlo en Node.
// js/motion.js las reexporta; las demás tareas las usan por nombre, nunca con valores sueltos.

// Curvas de GSAP por intención de uso.
export const CURVA = Object.freeze({
  salida: 'expo.out',
  suave: 'power3.out',
  sale: 'power2.in',
  cambio: 'power2.inOut',
  vaiven: 'sine.inOut',
  rebote: 'back.out(2)',
});

// Duraciones en segundos.
export const DURACION = Object.freeze({
  presion: 0.12,
  rapida: 0.18,
  base: 0.32,
  panel: 0.42,
  media: 0.5,
  vuelo: 0.7,
  entrada: 0.9,
  larga: 1.1,
});
