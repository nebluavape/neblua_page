# Dependencias autoalojadas (vendor)

Única librería de frontend aprobada para la Fase 2: **GSAP** (decisión del dueño del proyecto, 2026-10-30). Sin CDN.

| Campo    | Valor                                                                                                                                   |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Paquete  | `gsap` **3.15.0** (exacta, publicada el 2026-04-13)                                                                                     |
| Origen   | `npm pack gsap@3.15.0` → carpeta `dist/` del paquete oficial, archivos **sin modificar**                                                |
| Licencia | GSAP Standard "no charge" License — https://gsap.com/standard-license (uso comercial gratuito, incluye SplitText, Flip y ScrollTrigger) |
| Carpeta  | `js/vendor/gsap-3.15.0/`                                                                                                                |

## Archivos y peso

Peso medido con `gzip -9` (Netlify sirve Brotli, que es ~10 % menor). Brotli calculado con `zlib.brotliCompressSync` calidad 11.

| Archivo                | sha256                                                             | Bytes  | gzip   | Brotli | Cuándo se carga                      |
| ---------------------- | ------------------------------------------------------------------ | ------ | ------ | ------ | ------------------------------------ |
| `gsap.min.js`          | `92bb9a96476f983d212a2bc4f54c889039c1696dd4461d40a736860938570fbb` | 72 927 | 28 375 | 25 706 | inicial, todas las páginas de tienda |
| `SplitText.min.js`     | `419f7027a5f086a12cb7988736d8fdd3a6ed2200229661de25b6628ca7ced344` | 7 732  | 3 641  | 3 256  | inicial, solo en el inicio (hero)    |
| `Flip.min.js`          | `cbe3ca726350f8d230da38a14ce2384e7772e05a45cee6144dd7fe6dde868c2f` | 25 534 | 9 704  | 8 729  | diferido (`import()` tras `load`)    |
| `ScrollTrigger.min.js` | `b0b14d67b55b0c43c756ac0b106cfcb09d0879945f6ead64451065b0672916a2` | 44 575 | 18 000 | 16 225 | diferido, solo en el inicio          |

Los cuatro juntos suman 59,7 KB gzip: **no caben** en el presupuesto de 60 KB de JS inicial junto con la tienda. Por eso Flip y ScrollTrigger son diferidos (ver `DESIGN.md` §6.6).

## Cómo se carga

- Los UMD oficiales asignan `self.window`, lo que lanza `TypeError` si se importan como ES module (modo estricto). Los puentes `js/vendor/gsap*.js` los cargan como **script clásico** (`cargar-script.js`) con `await` de nivel superior y exportan el global.
- El código del proyecto importa solo los especificadores del importmap: `gsap`, `gsap/SplitText`, `gsap/Flip`, `gsap/ScrollTrigger`. Nunca la ruta con versión.
- Las páginas que usan GSAP al inicio precargan el archivo: `<link rel="preload" as="script" href="/js/vendor/gsap-3.15.0/gsap.min.js">` (y `SplitText.min.js` en el inicio) más `modulepreload` de los puentes.
- El panel (`admin.html`) **no** carga GSAP.

## Actualizar

1. `npm pack gsap@<versión exacta con ≥ 2 semanas publicada>` en una carpeta temporal.
2. Copiar los 4 archivos de `package/dist/` a `js/vendor/gsap-<versión>/` y borrar la carpeta anterior.
3. Cambiar la versión en los 4 puentes, en las precargas y en esta tabla (sha256 con `sha256sum`, pesos con `gzip -9c archivo | wc -c`).
4. `npm test` (incluye el test de presupuesto de JS) y `npm run test:e2e`.
