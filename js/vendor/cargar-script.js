// Carga un archivo UMD oficial como script clásico (una sola vez por URL).
// Los UMD de GSAP asignan `self.window`, lo que lanza error si se importan como módulo (modo estricto).
const cargados = new Map();

export function cargarScript(url) {
  const src = String(url);
  if (!cargados.has(src)) {
    cargados.set(
      src,
      new Promise((resolver, rechazar) => {
        const s = document.createElement('script');
        s.src = src;
        s.onload = () => resolver();
        s.onerror = () => rechazar(new Error(`No se pudo cargar ${src}`));
        document.head.append(s);
      }),
    );
  }
  return cargados.get(src);
}
