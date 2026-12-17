# SPEC Fase 2 — Rediseño de la tienda

Plan de tareas de la Fase 2 (se escribió para el orquestador de agy; desde la TASK-002 se ejecuta solo con Claude: director + subagentes, ver `docs/ESTADO-PROYECTO.md`). Fecha: 2026-10-30. Rama: `dev`.

**Lee antes:** `DESIGN.md` (fuente de verdad visual y de movimiento), `PRODUCT.md`, `CLAUDE.md` (reglas de diseño 1–15), `docs/gsap.md` (si la tarea anima), `docs/DECISIONES.md`.

**Estado:** Etapa A **aprobada** por el dueño el 2026-10-30. TASK-001 la hace el director (revisión de Argon); ninguna otra tarea arranca hasta que esté commiteada.

**Decisiones del dueño (2026-10-30)** que rigen todas las tareas:

1. Fuente **B**: Chakra Petch (solo titulares, precios y wordmark) + DM Sans. Sin motivos gamer (HUD, glitch, scanlines, pixel art). Referencia visual: `docs/prototipos/hero-b.html`; A queda como registro.
2. Wordmark tipográfico provisional (logo oficial y nombre público pendientes del cliente).
3. Textos nuevos (párrafo del hero, Cómo comprar, 404) aprobados **como borrador**; el cliente los valida en staging.
4. Destacados: orden del catálogo, solo productos con stock.
5. WhatsApp siempre visible, con botón flotante (reemplazada el 2026-11-08, ADR-031): ícono en la cabecera, pie y confirmación del pedido.
6. Sin la nota "desde Medellín" (ciudad de despacho pendiente del cliente); "Continuar al pago" → "Hacer pedido"; privacidad sin "comprobantes".
7. Impeccable no se actualiza durante esta fase.

**Reglas del director para esta fase:** gsap-skills, Impeccable y emil-design-eng son solo del director; los obreros usan `js/motion.js` y `docs/gsap.md`, y se rechaza todo GSAP directo fuera de `motion.js` que el spec no pida. QA visual por sección (1440 y 375 px contra DESIGN.md y el prototipo B), QA de movimiento con `prefers-reduced-motion` y solo `transform`/`opacity`, QA de presupuesto en cada tarea que agregue JS, y E2E en la rama real tras aplicar cualquier tarea que toque carrito, pedido o rutas. Un spec ambiguo se pregunta al dueño antes de despachar.

---

## 1. Alcance

- Cambio **solo de frontend** de la tienda pública: estructura multipágina, sistema visual, movimiento con GSAP y View Transitions.
- **No cambian:** `netlify/functions/**` (lógica, contratos y almacenes), el flujo de pedido (carrito → `POST orders` → `wa.me`), el formato del mensaje de WhatsApp (`js/tienda/whatsapp.js`), las reglas de negocio de `CLAUDE.md`, el panel salvo los 4 hallazgos de la TASK-011.
- Textos comerciales nuevos: solo los que están en `DESIGN.md` §12 o en este spec; cualquier otro se consulta.

## 2. Arquitectura que fija la TASK-001

```text
paginas/                       Fuentes de cada página (HTML con marcadores de parciales)
  inicio.html catalogo.html producto.html mayoristas.html pedido.html privacidad.html 404.html
parciales/                     cabecera.html, carrito.html (panel/hoja), pie.html, edad.html, cabeza.html (meta, importmap, preload)
css/base.css                   TASK-002: @font-face, tokens, reset, tipografía, utilidades
css/componentes.css            TASK-003: botones, campos, chips, stepper, tarjeta, toast, modal, esqueleto
css/paginas/<pagina>.css       Una por página, dueña la tarea de esa página
css/tienda.css                 Se mantiene solo mientras alguna página la cargue; la TASK-012 la retira
js/motion.js                   TASK-003: única puerta a GSAP (DESIGN.md §6.8)
js/vendor/                     GSAP 3.15.0 + puentes (ya entregado en la Etapa A, ver VENDOR.md)
js/tienda/paginas/<pagina>.js  Punto de entrada por página (reemplaza a main.js)
js/tienda/{carrito,catalogo,pedido,whatsapp,ui}.js   Se reutilizan; la lógica no cambia
js/tienda/productos-visual.js  TASK-003: mapa id → foto recortada y glow (DESIGN.md §2.2)
js/comun/formato.js            + slugProducto (TASK-001)
assets/productos/              Fotos recortadas (ya entregadas en la Etapa A)
assets/fuentes/                TASK-002: woff2 autoalojadas
```

- **Build:** `scripts/build.mjs` ensambla `paginas/*.html` + `parciales/*.html` (marcador `<!-- @parcial nombre -->`) en `dist/<ruta>/index.html` (`/` → `dist/index.html`, `/catalogo` → `dist/catalogo/index.html`, `producto.html` → `dist/producto/index.html`, `404.html` → `dist/404.html`) y copia `admin.html`, `css/`, `js/`, `assets/`. Sin dependencias nuevas.
- **Desarrollo:** `netlify dev` sirve `dist/` (`[dev] publish = "dist"`); `npm run dev` construye primero y vuelve a construir al cambiar `paginas/`, `parciales/`, `css/`, `js/` o `assets/` (`node scripts/build.mjs --vigilar`, con `fs.watch`).
- **Redirecciones** (`dist/_redirects`, generado por el build): `/producto/*  /producto/index.html  200`; `/index.html  /  301`. 404 propio: `dist/404.html`. Los enlaces viejos `/#producto-<id>` y `/#compra5-<id>` se resuelven en el cliente (DESIGN.md §11), porque el `#` no llega al servidor.
- **Contrato de pruebas:** los E2E usan roles accesibles y atributos `data-prueba`. Toda tarea que toque una página **conserva** los `data-prueba` de la tabla §5 (los obreros no pueden editar tests).

## 3. Plan y dependencias

| Tarea | Título                                                                                                             | Nivel                         | Riesgo | Depende de | Paralelo con  |
| ----- | ------------------------------------------------------------------------------------------------------------------ | ----------------------------- | ------ | ---------- | ------------- |
| 001   | Estructura multipágina, build de parciales, rutas, View Transitions, edad persistente, importmap, migración de E2E | director (Opus); revisa Argon | alto   | —          | —             |
| 002   | Tokens, fuentes autoalojadas y CSS base                                                                            | flash                         | bajo   | 001        | 011           |
| 003   | Componentes, `js/motion.js` y mapa visual de productos                                                             | argon                         | medio  | 002        | 011           |
| 004   | Cabecera, panel/hoja del carrito y vuelo al carrito                                                                | argon                         | medio  | 003        | 005, 006      |
| 005   | Inicio: hero coreografiado, neblina, destacados, banner 5+, cómo comprar                                           | argon                         | medio  | 003        | 004, 006      |
| 006   | Catálogo con filtros y buscador (Flip)                                                                             | flash                         | bajo   | 003        | 004, 005      |
| 007   | Página de producto                                                                                                 | argon                         | medio  | 004        | 008, 010      |
| 008   | Mayoristas (Compra 5+) con barra de progreso                                                                       | argon                         | medio  | 004        | 007, 010      |
| 009   | Pedido y confirmación (Turnstile, creación del pedido)                                                             | argon                         | alto   | 004        | 010           |
| 010   | Privacidad y 404                                                                                                   | flash                         | bajo   | 003        | 007, 008, 009 |
| 011   | Panel: 4 hallazgos del audit, sin GSAP                                                                             | flash                         | bajo   | —          | 002, 003      |
| 012   | Limpieza, revisión integral, Lighthouse y capturas finales                                                         | director                      | medio  | 004–010    | —             |

Máximo 3 en paralelo, con archivos disjuntos (columna "Archivos permitidos" de cada tarea).

Comando de verificación común (se agrega al final de cada tarea):

```bash
npm run lint && npm run format:check && npm test
```

Capturas de aceptación visual: el director las toma con `netlify dev` en 1440×900 y 375×812, y con `prefers-reduced-motion: reduce` si la tarea anima (`docs/prototipos/capturar.mjs` como base, `reducedMotion: 'reduce'`), y las compara con `DESIGN.md` §12 y con `docs/prototipos/capturas/`. Se guardan en `docs/capturas/fase-2/TASK-NNN-*.webp`.

---

## 4. Specs por tarea

### TASK-001: Estructura multipágina, build de parciales, rutas y migración de E2E

- Nivel inicial: director (Opus) · revisión Argon
- Riesgo: alto (toca tests, build, `netlify.toml` y el arranque de la tienda)
- Depende de: ninguna

**Objetivo.** La tienda pasa de una página con anclas a 7 páginas reales ensambladas por el build, con **paridad funcional** (mismo marcado y `css/tienda.css` de hoy, repartido por página), carrito compartido, verificación de edad que se recuerda, View Transitions entre páginas, importmap de GSAP en todas las páginas de tienda y los E2E migrados y en verde. El rediseño visual llega después.

**Contexto.**

- Hoy: `index.html` (secciones `#inicio`, `#marcas`, `#catalogo`, `#promociones`, `#carrito`, `#checkout`, `#privacidad`) y `js/tienda/main.js` (entrada única). Plantillas `<template>` en `index.html` usadas por `catalogo.js`.
- Reparto: inicio = hero + marcas; catálogo = `#catalogo`; producto = una tarjeta del catálogo ampliada (paridad: la misma plantilla filtrada por slug); mayoristas = `#promociones`; pedido = `#carrito` + `#checkout`; privacidad = `#privacidad`; 404 nueva con enlaces a `/` y `/catalogo`.
- `slugProducto(marca, modelo)` en `js/comun/formato.js`: minúsculas, sin tildes (`normalize('NFD')`), no alfanumérico → `-`, sin guiones repetidos ni en los extremos. Ejemplos: (`LOST MARY`, `MO5000`) → `lost-mary-mo5000`; (`SNOOPY`, `Snoopysmoke 15K`) → `snoopysmoke-15k`; (`DEATH ROW`, `Death Row 5000`) → `death-row-5000`. Sale de `nombreProducto(...).completo`: si el modelo ya incluye la marca, no la repite. `/producto/<id>` (enlaces viejos) también resuelve y se canoniza al slug con `history.replaceState`.
- Verificación de edad: al aceptar se guarda `neblua_edad_v1 = { aceptada: true, fecha }` en `localStorage` (try/catch); vale 30 días; si `localStorage` falla, vale para la pestaña (`sessionStorage`). El diálogo no reaparece al navegar entre páginas.
- View Transitions: `@view-transition { navigation: auto }` en `@media (prefers-reduced-motion: no-preference)`, `view-transition-name: cabecera` en la cabecera (`css/navegacion.css`). El nombre `foto-<id>` pasa a la TASK-007 (DESIGN.md §6.7).
- Importmap y precargas en `parciales/cabeza.html` (copiado del prototipo A, hoy retirado; ver el historial); `SplitText` solo en el inicio.
- Test nuevo `tests/presupuesto.test.mjs`: para cada página de `dist/`, suma el gzip (`zlib.gzipSync`, nivel 9) del grafo de módulos que se carga **antes** de `load` (scripts de módulo, sus `import` estáticos, los puentes de GSAP y los `.min.js` que estos cargan; no cuenta `import()` dinámicos) y falla si supera 60 000 bytes.
- Tests nuevos de `slugProducto` (8+ casos, incluidos tildes, `&`, espacios dobles y modelo con la marca) en `tests/formato.test.mjs`.
- E2E: migrar `tests/e2e/tienda.spec.js`, `movil.spec.js` y `ayudantes.js` a las rutas nuevas, a roles accesibles y a los `data-prueba` de §5; agregar: navegación `/catalogo` → `/producto/<slug>` → agregar → `/pedido`; `/#producto-mo` redirige a `/producto/lost-mary-mo5000`; ruta inexistente muestra la 404 propia con estado 404; la edad no reaparece al cambiar de página; sin scroll horizontal en las 7 páginas a 375 px.

**Archivos permitidos.**

- `paginas/**`, `parciales/**`, `index.html` (se elimina o queda como redirección), `404.html` si hace falta en la raíz
- `scripts/build.mjs`, `netlify.toml`, `package.json` (solo `scripts`)
- `js/tienda/**`, `js/comun/formato.js`
- `css/tienda.css` (solo para separar o mover reglas; sin cambios visuales)
- `tests/e2e/**`, `tests/humo.test.mjs`, `tests/formato.test.mjs`, `tests/presupuesto.test.mjs`, `playwright.config.js`
- `README.md` (sección de desarrollo local)

**Criterios de aceptación.**

- [ ] `npm run build` genera las 7 páginas en las rutas de §2, `_redirects` y los activos; `tests/humo.test.mjs` lo comprueba y sigue verificando que no se publican `docs/`, `tests/`, `.env` ni `fotos-trabajo/`.
- [ ] Las 7 páginas responden 200 en `netlify dev` (404 propia con estado 404 en una ruta inexistente) y comparten cabecera, pie, carrito y diálogo de edad desde `parciales/`.
- [ ] Agregar desde `/catalogo` y desde `/mayoristas`, ir a `/pedido`, registrar el pedido y ver el `wa.me` funciona igual que en la Fase 1 (mismo texto exacto del mensaje).
- [ ] `/#producto-<id>` y `/#compra5-<id>` llevan a la ruta nueva sin pintar el inicio antes.
- [ ] La verificación de edad se acepta una vez y no reaparece al navegar; "Salir" funciona como hoy.
- [ ] View Transitions activas en Chrome entre páginas; sin errores en Firefox (navegación normal).
- [ ] `npm test` (incluye presupuesto ≤ 60 KB y `slugProducto`) y `npm run test:e2e` en verde, dos corridas seguidas.
- [ ] Capturas de las 7 páginas a 1440 y 375 px sin regresiones frente a las de la Fase 1 (mismo aspecto, otra estructura).

**Comando de verificación.**

```bash
npm run lint && npm run format:check && npm test && npm run build && npm run test:e2e
```

**Fuera de alcance.** Cualquier cambio visual, `netlify/functions/**`, el panel, textos comerciales.

---

### TASK-002: Tokens, fuentes autoalojadas y CSS base

- Nivel inicial: flash · Riesgo: bajo · Depende de: TASK-001

**Objetivo.** Existe `css/base.css` con los tokens exactos de `DESIGN.md` §2.1, §4 y §5, `@font-face` de las fuentes elegidas (autoalojadas) y la tipografía de §3.2, cargado por todas las páginas de tienda antes de cualquier otro CSS. Se elimina Google Fonts.

**Contexto.**

- Tokens: copiar nombres y valores literales de `DESIGN.md` §2.1 (`--noche-950` … `--whatsapp`), §4 (`--e-1` … `--e-10`), §5 (`--radio-*`, `--elev-1`, `--elev-2`) y las variables tipográficas del prototipo `docs/prototipos/hero.css` (`--font-display`, `--font-texto`, `--display-peso`, `--display-tracking`, `--hero-titulo`, `--hero-alto-linea`).
- Fuente: **Chakra Petch 600/700 + DM Sans 400/500/600/700** (DESIGN.md §3.1; decisión del dueño). Chakra Petch solo en `display-*`, `.precio` y el wordmark. woff2 de Google Fonts (subconjunto `latin`), descargadas por el director y entregadas en `assets/fuentes/` antes de despachar; el obrero solo escribe `@font-face` con `font-display: swap` y los `size-adjust`/`ascent-override` de los fallbacks que el director le pase medidos.
- Base: `box-sizing`, `body` con `--noche-900`, `--texto`, cuerpo 16 px/1,5; `::selection`; barras de desplazamiento; `:focus-visible` común (§8); clases de tipografía `.display-xl/.display-l/.display-m/.display-s/.precio/.cuerpo-l/.pequeño`; `.sr-only`; `@media (prefers-reduced-motion: reduce) { *, ::before, ::after { scroll-behavior: auto } }`.
- `parciales/cabeza.html`: `<link rel="preload" as="font" type="font/woff2" crossorigin>` solo para la display 900 y DM Sans 400; quitar los `<link>` a Google Fonts.
- Test nuevo `tests/tokens.test.mjs`: (1) cada token de `DESIGN.md` §2.1 existe en `css/base.css` con el mismo valor; (2) `css/base.css`, `css/componentes.css` y `css/paginas/*.css` (los que existan) no contienen colores hex, `rgb()` ni `hsl()` fuera de `:root`, salvo `rgb(0 0 0 / …)` en sombras y `rgb(3 7 13 / 0.72)` del overlay; (3) ningún `outline: none` sin un `:focus-visible` en la misma regla o archivo.

**Archivos permitidos.** `css/base.css`, `assets/fuentes/**`, `parciales/cabeza.html`, `tests/tokens.test.mjs`.

**Criterios de aceptación.**

- [ ] `css/base.css` tiene todos los tokens de §2.1, §4 y §5 con sus valores literales; `tests/tokens.test.mjs` pasa.
- [ ] Ninguna página pide `fonts.googleapis.com` ni `fonts.gstatic.com` (verificar en la pestaña Red).
- [ ] Las fuentes cargan desde `/assets/fuentes/` con `font-display: swap`; el texto se ve con el fallback y cambia sin salto mayor de 2 px de alto de línea en el hero (captura a 375 px con red lenta).
- [ ] Foco visible con `--hielo` al tabular por cualquier enlace o botón de `/catalogo`.
- [ ] Captura del inicio a 1440 y 375 px: la tienda sigue funcionando (el aspecto puede mezclar lo viejo y lo nuevo).

**Fuera de alcance.** Componentes, páginas, `css/tienda.css`, JS.

---

### TASK-003: Componentes, capa de movimiento `js/motion.js` y mapa visual de productos

- Nivel inicial: argon · Riesgo: medio (las demás dependen de ella) · Depende de: TASK-002

**Objetivo.** Existen los componentes de `DESIGN.md` §9 en `css/componentes.css` con la matriz de estados §8 completa, los íconos SVG de §10, `js/motion.js` con la API exacta de §6.8 (curvas, duraciones y versión reducida) y `js/tienda/productos-visual.js` con fotos y glows de §2.2. Una página de muestra `paginas/_componentes.html` (no se publica) los enseña todos.

**Contexto.**

- Botones: `.boton` + `.boton-primario | .boton-secundario | .boton-whatsapp | .boton-icono`; alto 48 px (44 px el de ícono), `--radio-pill`, `control` 1 rem/600; estados exactos de §8 (spinner con `aria-busy="true"` como en `docs/prototipos/hero.css`).
- Campos: `.campo` (label arriba, input 48 px, 16 px, `--radio-s`, borde `--borde-control`), error con `aria-invalid` y mensaje `.campo-error` con ícono alerta.
- Chips `.chip` (`aria-pressed`), `.chip[aria-disabled="true"]` tachado + texto "Agotado"; stepper `.stepper` (botones de 44 px, valor `tabular-nums`, texto de límite); tarjeta `.tarjeta-producto` con `--glow` en línea, piso en `::before` (`opacity .55` → `1` en hover, `transition: opacity 160ms`); ficha `.ficha` (copiar del prototipo); toast `.toast` (`role="status"`, máx. 2); modal sobre `<dialog>` (`.modal`); aviso `.aviso[data-tipo=exito|aviso|error]`; esqueleto `.esqueleto` (brillo con `opacity` 0,5↔1, 1,2 s, CSS; quieto en reducido); barra `.barra-progreso` (`role="progressbar"`, relleno con `transform: scaleX()`, origen izquierda).
- `js/motion.js`: implementar la API de §6.8 con los valores de §6.2–§6.4 y `docs/gsap.md`. `entradaHero` y `neblina`: portar de `docs/prototipos/hero.js` sin cambiar tiempos ni curvas. `Flip` y `ScrollTrigger` con `await import()` dentro del helper. `toast` y `abrirModal` deben funcionar aunque GSAP no haya cargado (fallback con clases CSS).
- `js/tienda/productos-visual.js`: `export function visualProducto(p) → { foto, glow }` usando la tabla de §2.2 por `id`, con fallback a `p.photo` y `p.accent`. Test en `tests/productos-visual.test.mjs`.
- Íconos: `js/tienda/iconos.js` con `icono(nombre)` que devuelve un `<svg>` (creado con `createElementNS`, sin `innerHTML`), trazo 1,8, 24 px.

**Archivos permitidos.** `css/componentes.css`, `js/motion.js`, `js/tienda/productos-visual.js`, `js/tienda/iconos.js`, `paginas/_componentes.html`, `tests/productos-visual.test.mjs`, `tests/motion.test.mjs`, `scripts/build.mjs` (solo para excluir páginas que empiezan con `_`).

**Criterios de aceptación.**

- [ ] `paginas/_componentes.html` muestra cada componente en todos sus estados (incluidos disabled y cargando); captura a 1440 y 375 px aprobada contra §8.
- [ ] `js/motion.js` exporta exactamente la API de §6.8; `tests/motion.test.mjs` comprueba que `CURVA` y `DURACION` tienen los valores de §6.2/§6.3 y que ningún otro archivo de `js/` importa `gsap` (búsqueda en el árbol).
- [ ] Con `prefers-reduced-motion: reduce`, `toast`, `abrirModal`, `abrirPanel` y `progreso` dejan el estado final visible sin desplazamiento (prueba manual en `_componentes.html` + captura).
- [ ] El modal atrapa el foco, Esc lo cierra (si no es el de edad) y devuelve el foco al disparador.
- [ ] `grep -rn "alert(\|confirm(\|prompt(" js/tienda js/motion.js` no encuentra nada.
- [ ] Ningún glifo Unicode de la lista de §10 en `css/componentes.css` ni en `js/tienda/iconos.js`.

**Fuera de alcance.** Páginas reales, la cabecera y el carrito (TASK-004), `js/tienda/carrito.js`.

---

### TASK-004: Cabecera, panel/hoja del carrito y vuelo al carrito

- Nivel inicial: argon · Riesgo: medio · Depende de: TASK-003

**Objetivo.** La cabecera y el carrito de `DESIGN.md` §9 y §12.7 funcionan en todas las páginas: panel derecho de 420 px en escritorio (≥ 768 px) y hoja inferior al 88 % en móvil, con el vuelo del producto al botón del carrito.

**Contexto.**

- Cabecera (`parciales/cabecera.html`): wordmark "NEBLUA" (display 900, 1,6 rem) + "TIENDA" (texto 600, 0,8 rem, `--texto-2`); nav Catálogo · Mayoristas · Cómo comprar (`/#como-comprar`); insignia 18+; botón carrito 44×44 con ícono bolsa y contador (`data-prueba="contador-carrito"`). Alto 72 px (64 en móvil), fija, fondo `--noche-900` al 92 %, borde inferior `--linea` solo cuando hay scroll (clase, sin animar). Móvil: menú con `<dialog>` para la nav.
- Carrito (`parciales/carrito.html` + `js/tienda/panel-carrito.js`): líneas con miniatura (`visualProducto`), nombre, sabor, modalidad, stepper, quitar; total; "Hacer pedido" → `/pedido`; "Vaciar carrito" con `abrirModal` de confirmación; vacío con "Ver catálogo". Usa el estado y las reglas de `js/tienda/carrito.js` **sin cambiar su lógica** (solo se le pueden agregar eventos de cambio si no existen).
- Apertura: botón carrito, y después de agregar en escritorio **no** se abre solo (solo vuelo + toast "Agregado: OS5000 · Mary Dream"); en móvil tampoco. `abrirPanel`/`cerrarPanel` (§6.4): Esc, clic en el fondo y arrastre hacia abajo en la hoja cierran; foco atrapado; `aria-modal`.
- Vuelo: exportar `agregarConVuelo(imgOrigen, item)` en `js/tienda/panel-carrito.js` que llama `volarAlCarrito(img, botonCarrito)` y después agrega con la función actual de `carrito.js`. Las páginas 005–008 lo usan.
- Se eliminan `.quick-mobile-cart` y `.mobilebar` (el WhatsApp flotante ya lo quitó la TASK-001). El ícono de WhatsApp de la cabecera se conserva con su `aria-label` y su `data-whatsapp` (lo rellena `applyStoreWhatsapp`).

**Archivos permitidos.** `parciales/cabecera.html`, `parciales/carrito.html`, `css/paginas/cabecera-carrito.css`, `js/tienda/panel-carrito.js`, `js/tienda/carrito.js` (solo agregar un evento de cambio si falta), `paginas/*.html` (solo para quitar la barra móvil, el flotante y la sección vieja del carrito).

**Criterios de aceptación.**

- [ ] En las 7 páginas, el contador refleja el carrito (persistido en `localStorage`) y el panel/hoja abre y cierra con teclado, clic y arrastre (móvil).
- [ ] Agregar desde una tarjeta hace el vuelo (0,7 s, `expo.out`) y el rebote del contador; con movimiento reducido no hay vuelo y sí toast.
- [ ] Las reglas de Compra 5+ (mínimo 5, máximo 10 por sabor) y los precios del carrito no cambian (E2E de la TASK-001 en verde).
- [ ] Cabecera y carrito cumplen la matriz §8 (captura con foco visible en el botón carrito y en "Hacer pedido").
- [ ] Capturas 1440 y 375 (carrito cerrado, abierto con 3 líneas, vacío) iguales a §12.7.

**Fuera de alcance.** Contenido de las páginas, `js/tienda/pedido.js`, el formulario.

---

### TASK-005: Inicio con hero coreografiado y neblina

- Nivel inicial: argon · Riesgo: medio · Depende de: TASK-003 (y de 004 para el botón "Agregar", que puede llamar a un stub hasta que 004 se aplique)

**Objetivo.** `/` es el de `DESIGN.md` §12.1: hero del prototipo A/B aprobado con la entrada GSAP y la neblina, fila de marcas, 4–6 destacados, banner de Compra 5+ con el abanico (ScrollTrigger 2), "Cómo comprar" en 3 pasos y el momento ScrollTrigger 1.

**Contexto.**

- Hero: portar `docs/prototipos/hero-b.html` y `hero.css` (valores de B: `--hero-titulo` de DESIGN.md §3.1 y el `padding-block` de `.linea`) a `paginas/inicio.html` + `css/paginas/inicio.css`, sin los controles del prototipo. Titular "Otra<br>atmósfera." (texto actual). Texto: "Elige tu referencia y tu sabor, registra el pedido y ciérralo por WhatsApp. Pagas por Nequi o Bre-B; el envío se paga al recibir." (borrador aprobado; lo valida el cliente en staging). CTAs: "Ver catálogo" (primario) y "Compra 5+ por mayor" (secundario).
- Producto del hero y destacados: los primeros productos del catálogo normal **con stock** en el orden del catálogo (decisión del dueño); el hero usa el primero cuya foto recortada exista. Si ninguno tiene stock, el hero muestra el primero sin el botón "Agregar" y con "Agotado".
- Movimiento: `entradaHero(hero)` y `neblina(hero)` de `js/motion.js`; ScrollTrigger con `momentoScroll('hero', hero)` y `momentoScroll('abanico', banner)` cargados en `requestIdleCallback` tras `load`.
- LCP: la foto del hero con `fetchpriority="high"` + `preload`; el `src` del hero se fija en el HTML con el producto por defecto y JS lo cambia solo si el destacado es otro (con `cruzar`).
- Marcas: fila tipográfica con los nombres reales de las marcas del catálogo, enlaces a `/catalogo?marca=<marca>`; sin logos de las marcas.
- Cómo comprar (`id="como-comprar"`): 1 "Elige referencia, sabor y cantidad" · 2 "Registra tu pedido: reservamos el stock" · 3 "Paga por Nequi o Bre-B por WhatsApp y recibe". Numeración permitida (es una secuencia).

**Archivos permitidos.** `paginas/inicio.html`, `css/paginas/inicio.css`, `js/tienda/paginas/inicio.js`.

**Criterios de aceptación.**

- [ ] Entrada del hero idéntica en tiempos y curvas al prototipo (DESIGN.md §6.4); capturas a 250, 600 y 1000 ms y final a 1440 px parecidas a `docs/prototipos/capturas/hero-b-entrada-*.webp`; a 320, 375 y 1440 px ninguna palabra del titular se parte ni la máscara corta tildes (comparación de capturas con y sin `overflow` en `.linea-mask`).
- [ ] Con movimiento reducido: todo visible y quieto (capturas 1440 y 375 `-reducido`).
- [ ] Exactamente 2 ScrollTriggers en la página (`ScrollTrigger.getAll().length === 2`), ambos con `scrub`; ninguno en reducido.
- [ ] Lighthouse móvil (Moto G Power, 4G lento) sobre `netlify dev` + build: rendimiento ≥ 90, LCP < 2,5 s, CLS < 0,05; `tests/presupuesto.test.mjs` en verde.
- [ ] "Agregar" del hero agrega el producto destacado (con selector de sabor si hay varios con stock) y hace el vuelo.
- [ ] Sin scroll horizontal a 375 px; capturas 1440 y 375 iguales a §12.1.

**Fuera de alcance.** Cabecera, carrito, catálogo y `js/motion.js` (si falta un helper: BLOQUEADO).

---

### TASK-006: Catálogo con filtros animados con Flip

- Nivel inicial: flash · Riesgo: bajo · Depende de: TASK-003

**Objetivo.** `/catalogo` según `DESIGN.md` §12.2: rejilla de `.tarjeta-producto`, filtros por marca y por puffs (chips), buscador en vivo y reordenamiento con `reordenarConFlip`.

**Contexto.**

- Datos: `fetchCatalog()` de `js/tienda/catalogo.js` (sin cambiar). Tarjeta: foto de `visualProducto(p)`, marca (`pequeño`, `--texto-2`), nombre (`display-s`), puffs (`puffsCorto`), precio (`precio`), "Desde $X por mayor" si el producto existe en Compra 5+, enlace a `/producto/<slugProducto>` en toda la tarjeta. Sin selects dentro de la tarjeta.
- Filtros: marca (una a la vez + "Todas") y puffs en 3 rangos: ≤ 8.000, 8.001–20.000, > 20.000 (derivados del número de `puffs`). Estado en la URL (`?marca=&puffs=&q=`) con `history.replaceState`. Contador `aria-live="polite"`: "N referencias".
- Buscador: marca, modelo y sabores; sin resultados: aviso + "Ver todo".
- Animación: `reordenarConFlip(tarjetas, aplicarFiltro)` (`media`, `cambio`); en reducido, corte directo.
- Carga: esqueleto de 6 tarjetas; error: aviso + "Reintentar".
- Lógica de filtrado como función pura `filtrarCatalogo(productos, { marca, puffs, q })` en `js/tienda/filtros.js` con test.

**Archivos permitidos.** `paginas/catalogo.html`, `css/paginas/catalogo.css`, `js/tienda/paginas/catalogo.js`, `js/tienda/filtros.js`, `tests/filtros.test.mjs`.

**Criterios de aceptación.**

- [ ] `tests/filtros.test.mjs` cubre marca, cada rango de puffs, búsqueda por sabor con y sin tildes, combinación y vacío.
- [ ] `/catalogo?marca=LOST%20MARY` abre filtrado; cambiar filtros actualiza la URL sin recargar.
- [ ] Al filtrar, las tarjetas se reordenan con Flip (≤ 0,5 s) sin saltos de scroll; en reducido, cambio inmediato.
- [ ] Esqueleto, error con reintento y "sin resultados" visibles en capturas.
- [ ] Capturas 1440 y 375 (2 columnas) iguales a §12.2; sin scroll horizontal.

**Fuera de alcance.** Página de producto, carrito, `catalogo.js` (solo se lee).

---

### TASK-007: Página de producto

- Nivel inicial: argon · Riesgo: medio · Depende de: TASK-004

**Objetivo.** `/producto/<slug>` según `DESIGN.md` §12.3: escena con neblina quieta y glow del producto, fotos dispositivo/caja, sabores con disponibilidad real, cantidad, "Agregar al carrito" con vuelo, enlace a Compra 5+ y descripción.

**Contexto.**

- Resolver el slug contra el catálogo normal con `slugProducto`; slug desconocido → contenido de la 404 con `noindex` (la ruta responde 200 por la reescritura; el título y el mensaje dicen "No encontramos esa referencia").
- Sabores: chips con stock público (`loadOrderPublic`/`refreshStockUI` actuales); "Quedan N" solo si N ≤ 3; "Agotado" no seleccionable; **preselecciona el primer sabor con stock** (corrige el hallazgo P1 del critique: hoy 6 de 9 tarjetas abren en un sabor agotado). Todo agotado: botón deshabilitado + "Sin stock por ahora".
- Cantidad: stepper 1–10 con el límite por sabor de las reglas actuales (texto "Máximo 10 por sabor, sumando Compra 5+").
- Móvil: barra fija inferior con "Agregar · $precio×cantidad" (48 px) visible cuando el botón principal sale de pantalla (`IntersectionObserver`, sin animar posición: aparece con `autoAlpha` vía helper o clase).
- Foto: `view-transition-name: foto-<id>` en la foto principal y en la tarjeta del catálogo en la que se hizo clic (`pageswap`); la foto debe existir en el primer pintado de la página (HTML inicial o `<link rel="expect" blocking="render">`, DESIGN.md §6.7). Interruptor dispositivo/caja con `cruzar`. Archivos extra permitidos: `css/navegacion.css` y `js/tienda/paginas/catalogo.js` (solo el `pageswap`).
- Aviso de nicotina una vez, bajo la descripción.
- Meta: `<title>` "OS5000 · LOST MARY | NEBLUA TIENDA", `description` con puffs y precio.

**Archivos permitidos.** `paginas/producto.html`, `css/paginas/producto.css`, `js/tienda/paginas/producto.js`.

**Criterios de aceptación.**

- [ ] Las 9 referencias abren por slug; un slug inválido muestra "No encontramos esa referencia".
- [ ] El sabor preseleccionado siempre tiene stock cuando existe alguno (E2E existente + captura con stock parcial).
- [ ] Agregar respeta el límite de 10 por sabor y hace el vuelo; el carrito muestra modalidad "Catálogo".
- [ ] Transición de la foto desde la tarjeta del catálogo en Chrome (grabación o 3 capturas).
- [ ] Capturas 1440 y 375 iguales a §12.3, con foco visible en los chips.

**Fuera de alcance.** Precios, stock y reglas (vienen del servidor y de `carrito.js`), Compra 5+.

---

### TASK-008: Mayoristas (Compra 5+) con barra de progreso

- Nivel inicial: argon · Riesgo: medio · Depende de: TASK-004

**Objetivo.** `/mayoristas` según `DESIGN.md` §12.4: reglas claras en dos líneas, una tarjeta por referencia de Compra 5+ con sabores (uno o surtidos) y la barra "Te faltan N para precio por mayor" animada con `progreso`.

**Contexto.**

- Catálogo `bulk` de `site-config` (sin cambiar la lógica de `carrito.js`: mínimo 5 de la misma referencia, máximo 10 por sabor sumando ambas modalidades). Precio por unidad 5+ y "normal $X" tachado al lado **solo** si la referencia existe en el catálogo normal (dato real, sin inventar ahorro).
- Sabores: lista con stepper por sabor (0–10, con stock real; agotados deshabilitados). La barra: `valor = min(unidades, 5) / 5`; texto `aria-live`: "Te faltan N para precio por mayor" → "Precio por mayor activo · N unidades"; relleno `--hielo` → `--exito` al llegar a 5.
- "Agregar N al carrito" deshabilitado hasta 5; con 5+ agrega con `agregarConVuelo`.
- Bloque "¿Varias referencias?" con el enlace de cotización por WhatsApp actual (oculto sin número, ADR-020).
- Ancla por referencia (`id="<id>"`) para los enlaces viejos `/#compra5-<id>`.

**Archivos permitidos.** `paginas/mayoristas.html`, `css/paginas/mayoristas.css`, `js/tienda/paginas/mayoristas.js`.

**Criterios de aceptación.**

- [ ] La barra avanza en cada cambio (`media`, `cambio`) y en reducido salta al valor; `aria-valuenow` correcto.
- [ ] No se puede agregar con menos de 5 ni pasar de 10 por sabor (E2E "5 unidades de Compra 5+" en verde).
- [ ] El precio normal tachado solo aparece cuando existe en el catálogo normal.
- [ ] Capturas 1440 y 375 con 0, 3 y 5 unidades iguales a §12.4.

**Fuera de alcance.** Reglas de Compra 5+ (pendientes de ratificar por el cliente), precios.

---

### TASK-009: Pedido y confirmación

- Nivel inicial: argon · Riesgo: alto (Turnstile y creación del pedido) · Depende de: TASK-004

**Objetivo.** `/pedido` según `DESIGN.md` §12.5: formulario de un paso con resumen, Turnstile y estados de carga/error, y la confirmación con el código `NV-…`, copiar y el botón de WhatsApp protagonista. La lógica de `js/tienda/pedido.js` y `whatsapp.js` no cambia.

**Contexto.**

- Campos y validaciones actuales (ADR-017): nombre, celular (10 dígitos, empieza por 3), ciudad, dirección, barrio/indicaciones opcional (≤ 160), edad y privacidad; honeypot `website` intacto. Validación al salir del campo y al enviar; primer error con foco; mensajes de §8.
- Envío: botón "Registrar mi pedido" con `aria-busy` mientras espera; errores del servidor (400, 409 "Hubo mucha demanda…", 429, 503) en un `.aviso` de error sobre el botón, con el texto que ya devuelve el servidor; nunca `alert()`.
- Turnstile: mismo contenedor y carga que hoy (`#checkoutTurnstile`), tema oscuro (`data-theme="dark"`), centrado; en `netlify dev` sin secreto se omite como hoy.
- Confirmación (mismo `/pedido`, estado `data-estado="creado"`): ícono check `--exito`, "Pedido registrado", código en `display-m` + botón "Copiar" (toast "Código copiado"), "Reservamos tu stock por N horas" (dato del servidor), botón `.boton-whatsapp` de ancho completo y 56 px con ícono: "Enviar mi pedido por WhatsApp" (`wa.me` de `whatsapp.js`); sin número configurado, el aviso actual. Debajo: siguientes pasos y "Seguir viendo productos".
- Resumen: líneas del carrito con miniatura, subtotal, "El envío lo pagas al recibir". En móvil, plegable arriba del formulario.
- "Continuar al pago" → "Hacer pedido" y el párrafo "desde Medellín" ya los quitó la TASK-001; no se vuelven a poner (ciudad de despacho pendiente del cliente).

**Archivos permitidos.** `paginas/pedido.html`, `css/paginas/pedido.css`, `js/tienda/paginas/pedido.js`, `js/tienda/pedido.js` (solo cambios de presentación: clases, estados y textos de esta sección; nada de la petición, el cuerpo ni la validación del servidor).

**Criterios de aceptación.**

- [ ] El E2E "registrar el pedido: código, texto exacto del wa.me sin datos personales y stock reservado" pasa sin cambios de aserciones (solo selectores de §5).
- [ ] Cada error del servidor se muestra en el aviso y el botón vuelve a su estado; el doble clic no crea dos pedidos.
- [ ] Turnstile visible y funcional en staging con la llave de prueba (verificación del director).
- [ ] Botón de WhatsApp: 56 px, contraste ≥ 4,5:1, foco visible; `target="_blank" rel="noopener noreferrer"` como hoy.
- [ ] Capturas 1440 y 375: formulario vacío, con errores, enviando, confirmación con y sin número de WhatsApp.

**Fuera de alcance.** `netlify/functions/**`, `whatsapp.js`, reglas de validación del servidor.

---

### TASK-010: Privacidad y 404

- Nivel inicial: flash · Riesgo: bajo · Depende de: TASK-003

**Objetivo.** `/privacidad` y la 404 propia con el sistema visual (DESIGN.md §12.6).

**Contexto.**

- Privacidad: texto actual en columna de 65 ch, título `display-l`, subtítulos `display-m` ("Qué datos usamos", "Para qué", "Quién los ve", "Tus derechos", "Mayores de edad"). La mención a "comprobantes que adjuntes" ya la quitó la TASK-001. No cambiar el resto del contenido legal.
- 404: neblina quieta (sin JS de movimiento), "404" en `display-xl`, "Esta página se perdió en la niebla." (borrador aprobado; lo valida el cliente), botones "Ver catálogo" (primario) e "Ir al inicio" (secundario). `<meta name="robots" content="noindex">`.

**Archivos permitidos.** `paginas/privacidad.html`, `paginas/404.html`, `css/paginas/legal.css`.

**Criterios de aceptación.**

- [ ] Una ruta inexistente responde 404 con esta página (E2E de la TASK-001).
- [ ] Privacidad sin "comprobantes"; medida de línea ≤ 70 caracteres a 1440 px.
- [ ] Capturas 1440 y 375 iguales a §12.6.

**Fuera de alcance.** Cambios al texto legal más allá de la frase indicada.

---

### TASK-011: Panel — 4 hallazgos del audit (sin GSAP)

- Nivel inicial: flash · Riesgo: bajo · Depende de: ninguna

**Objetivo.** Corregir en el panel los 4 hallazgos de `docs/RESUMEN-FASE-1.md` §9 sin cambiar su identidad ni cargar GSAP.

**Contexto.**

1. **Cabecera de ~270 px en móvil:** a < 768 px, cabecera compacta de ≤ 56 px (marca + menú de sesión) y las 9 pestañas en **una fila desplazable** horizontal (`overflow-x: auto`, `scroll-snap-type: x proximity`, sin barra visible, pestaña activa visible al cargar con `scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'instant' })`). El contenido debe empezar antes de 130 px.
2. **Desplegables de 32 px:** los `<summary>` de Stock ("Por producto", "Pegar CSV", "Sabores sin stock") a 44 px de alto mínimo.
3. **Colores fuera de las variables:** `#45caff` → `--foco`, `#1ba9fc` → `--brillo`, sombras `#0003`/`#0008`/`#000c` → `--sombra-1/2/3` en `:root` de `css/admin.css`.
4. **Foco sin estilo:** `:focus-visible` común para `a`, `button`, `summary`, `textarea`, `input`, `select` con `outline: 2px solid var(--foco); outline-offset: 2px`.

**Archivos permitidos.** `css/admin.css`, `js/admin/app.js` (solo el `scrollIntoView` de la pestaña activa).

**Criterios de aceptación.**

- [ ] A 375 px el contenido de la pestaña activa empieza en y ≤ 130 px (medición en Playwright, captura de Pedidos y Stock).
- [ ] Los 3 `summary` miden ≥ 44 px.
- [ ] `css/admin.css` no tiene hex ni `#000x` fuera de `:root`.
- [ ] Foco visible al tabular por pestañas, botones y `textarea`.
- [ ] `admin.html` no carga nada de `js/vendor/`; E2E del panel en verde.

**Fuera de alcance.** Rediseño del panel, `js/admin/vistas/**`, permisos.

---

### TASK-012: Limpieza, revisión integral y medición final

- Nivel: director · Riesgo: medio · Depende de: TASK-004 a 010

**Objetivo.** Cerrar la Fase 2: sin restos de la tienda vieja, piezas que encajan y presupuesto comprobado.

**Contexto y tareas.**

- Retirar `css/tienda.css` y cualquier página que aún lo cargue; borrar `js/tienda/main.js` si quedó sin uso; quitar plantillas y clases muertas.
- `impeccable detect` sobre `dist/` y `/impeccable critique` de inicio, catálogo, producto y pedido; corregir lo mecánico.
- Lighthouse móvil en staging (`neblua-staging`) para las 7 páginas: rendimiento ≥ 90, LCP < 2,5 s, CLS < 0,05, accesibilidad ≥ 95.
- Capturas finales 1440 y 375 (y reducido) de las 7 páginas en `docs/capturas/fase-2/final/`.
- Actualizar `docs/HANDOFF.md`, `DESIGN.md` (lo que cambió al construir) y `README.md`.
- ADR nuevos: multipágina con parciales (reemplaza en parte ADR-010), GSAP autoalojado, fuente elegida.

**Criterios de aceptación.**

- [ ] Ningún archivo de la tienda carga `css/tienda.css`; `npm run build` no lo copia.
- [ ] `npm test`, `npm run test:e2e` en verde dos veces y E2E remotos en staging en verde.
- [ ] Métricas de Lighthouse cumplidas en las 7 páginas (tabla en `docs/HANDOFF.md`).

---

## 5. Contrato `data-prueba` (lo fija la TASK-001; nadie lo quita)

| Atributo                         | Elemento                                                                                                             |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `data-prueba="contador-carrito"` | Contador del botón carrito                                                                                           |
| `data-prueba="abrir-carrito"`    | Botón del carrito en la cabecera                                                                                     |
| `data-prueba="panel-carrito"`    | Panel / hoja del carrito                                                                                             |
| `data-prueba="linea-carrito"`    | Cada línea del carrito                                                                                               |
| `data-prueba="total-carrito"`    | Total del carrito                                                                                                    |
| `data-prueba="unidades-carrito"` | Total de unidades                                                                                                    |
| `data-prueba="hacer-pedido"`     | Botón que lleva a `/pedido`                                                                                          |
| `data-prueba="tarjeta-producto"` | Cada tarjeta del catálogo                                                                                            |
| `data-prueba="selector-sabor"`   | Control de sabores del producto (hoy un `<select>`; si pasa a chips, el director actualiza el E2E en la misma tarea) |
| `data-prueba="agregar"`          | Botón agregar (producto, hero, mayoristas)                                                                           |
| `data-prueba="limite-sabor"`     | Texto del límite de 10 por sabor                                                                                     |
| `data-prueba="progreso-5"`       | Retirado por ADR-036 (antes: barra de Compra 5+)                                                                     |
| `data-prueba="form-pedido"`      | Formulario de pedido                                                                                                 |
| `data-prueba="registrar-pedido"` | Botón "Registrar mi pedido"                                                                                          |
| `data-prueba="pedido-creado"`    | Bloque de confirmación                                                                                               |
| `data-prueba="codigo-pedido"`    | Código `NV-…`                                                                                                        |
| `data-prueba="enlace-whatsapp"`  | Botón "Enviar mi pedido por WhatsApp"                                                                                |
| `data-prueba="dialogo-edad"`     | Diálogo de verificación de edad                                                                                      |

Los nombres accesibles de "Soy mayor de 18", "Salir", "Registrar mi pedido" y "Agregar al carrito" se mantienen.
