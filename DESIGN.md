# DESIGN.md — NEBLUA VAPE (Fase 2)

Sistema visual y de movimiento de la tienda pública. Es la fuente de verdad para las tareas de la Fase 2 (`docs/SPEC-FASE-2.md`). Producto y reglas de negocio: `PRODUCT.md` y `CLAUDE.md`. Prototipo de referencia del hero: **`docs/prototipos/hero-b.html`** (capturas `hero-b-*` en `docs/prototipos/capturas/`); la opción A se descartó y su prototipo queda solo en el historial de git.

Estado: **aprobado por el dueño el 2026-10-30** (Etapa A). Decisiones: fuente B (§3.1), wordmark tipográfico provisional, destacados por orden del catálogo con stock. El WhatsApp flotante se agregó el 2026-11-08 (ADR-031). La rotación del hero, el video de neblina y Compra 5+ con scroll se agregaron el 2026-11-08 (ADR-032). La pausa del hero cambió el 2026-11-10 (ADR-034) y ese día el logo oficial y el nombre NEBLUA VAPE reemplazaron el wordmark provisional (ADR-035).

---

## 1. Dirección

**Tesis: escaparate de noche.** Cada dispositivo es la única fuente de luz sobre un azul marino casi negro; su color tiñe la neblina y el piso donde se apoya. La interfaz es sobria (texto claro, botones hielo, bordes finos) para que el color lo pongan los productos.

- **Escena física:** el comprador abre el enlace desde Instagram o WhatsApp en el celular, muchas veces de noche y con la pantalla en brillo bajo. Por eso la tienda es oscura; no es una elección por categoría.
- **Lo que rechaza:** la plantilla de tienda (hero partido con texto y foto, fila de tarjetas iguales debajo) y los clichés del sitio actual: eyebrows numerados, palabra resaltada, glifos Unicode como íconos, glassmorphism y halos sin dirección.
- **Momento memorable:** el titular gigante "OTRA ATMÓSFERA." con el dispositivo **delante** de las letras (profundidad real), sobre una neblina del color de ese dispositivo.
- **Marca:** se conserva el azul marino + neón hielo y el color propio de cada producto. Logo oficial "NEBLUA VAPE" (ADR-035): 48 px de alto en cabecera, 72 px en el pie y 96 px en la verificación de edad. Sus letras blancas y cian contrastan con `--noche-900` y combinan con `--hielo`; a 48 px queda apenas más alto que los botones de 44 px. No se precarga: el LCP sigue siendo la foto del hero. No se anima ni se recolorea.

## 2. Color

### 2.1 Tokens

Contraste medido sobre `--noche-900` salvo que se indique.

| Token             | Valor        | Rol                                                                               | Contraste           |
| ----------------- | ------------ | --------------------------------------------------------------------------------- | ------------------- |
| `--noche-950`     | `#03070d`    | Fondo profundo de la neblina, borde inferior del hero                             | —                   |
| `--noche-900`     | `#050b14`    | Fondo de página (`body`, `html`, `theme-color`)                                   | —                   |
| `--noche-800`     | `#0a1626`    | Superficies: tarjetas, panel del carrito, campos                                  | —                   |
| `--noche-700`     | `#0f2034`    | Superficie elevada: hover de tarjeta, botón deshabilitado, filas                  | —                   |
| `--linea`         | `#1d3550`    | Bordes decorativos y separadores (no delimitan controles)                         | 1,9:1 (decorativo)  |
| `--borde-control` | `#46698c`    | Borde de campos, selects, chips y botón secundario                                | 3,4:1 (WCAG 1.4.11) |
| `--texto`         | `#eef6ff`    | Texto principal y titulares                                                       | 18,1:1              |
| `--texto-2`       | `#a7bccf`    | Texto secundario, ayudas, metadatos                                               | 10,1:1 (8,4 en 700) |
| `--texto-3`       | `#7d93a8`    | Placeholder y texto deshabilitado                                                 | 5,2:1 sobre 700     |
| `--hielo`         | `#9feaff`    | Acción primaria, foco, contador del carrito, enlaces activos                      | 14,7:1              |
| `--hielo-hover`   | `#c4f2ff`    | Hover de la acción primaria                                                       | —                   |
| `--sobre-hielo`   | `#04121f`    | Texto sobre `--hielo`                                                             | 14,1:1              |
| `--azul-hondo`    | `#1d3dff`    | Solo neblina (capas frías)                                                        | —                   |
| `--exito`         | `#5be3a1`    | Confirmaciones, "Disponible", pedido creado                                       | 12,2:1              |
| `--aviso`         | `#ffb454`    | Stock bajo real ("Quedan 2"), avisos no bloqueantes                               | 11,2:1              |
| `--error`         | `#ff7a8a`    | Errores de validación y de servidor, "Agotado"                                    | 7,9:1               |
| `--whatsapp`      | `#25d366`    | Botón "Enviar mi pedido por WhatsApp" y botón flotante (texto `--sobre-hielo`)    | 9,5:1 texto         |
| `--glow`          | por producto | Luz del dispositivo: neblina, piso, sombra de la foto, borde activo de su tarjeta | —                   |

Reglas:

- **Estrategia "comprometida por producto":** la interfaz es azul + hielo; el único color saturado de cada escena es el `--glow` del producto que está en pantalla. Nunca dos glows distintos compitiendo en el mismo bloque, salvo la rejilla del catálogo (uno por tarjeta, contenido en su tarjeta).
- `--glow` nunca colorea texto ni fondos de botones (contraste variable). Solo luz: degradados, sombra de la foto, borde de 1 px.
- Sin degradado en texto. Sin colores sueltos en el CSS: todo color pasa por un token (un test de `node:test` de la TASK-002 lo verifica).
- Selección de texto: fondo `--hielo`, texto `--sobre-hielo`. Barra de desplazamiento: pista `--noche-900`, pulgar `--linea`.

### 2.2 Glow por producto

Medido sobre las fotos recortadas (tono dominante del dispositivo llevado a saturación ≥ 75 % y brillo 100 %). Vive en `js/tienda/productos-visual.js` (mapa por `id`, TASK-003); si un producto nuevo no está en el mapa, se usa el `accent` del catálogo.

| `id`      | Foto recortada (`assets/productos/`)      | Glow      | `accent` actual del catálogo |
| --------- | ----------------------------------------- | --------- | ---------------------------- |
| `mo`      | `lost-mary-mo5000-frozen-edition.webp`    | `#ff443f` | `#ff808f`                    |
| `os`      | `lost-mary-os5000.webp`                   | `#ff3f75` | `#fa68b5`                    |
| `snoopy`  | `snoopysmoke-15000-extra-tank.webp`       | `#b8ff3f` | `#95ff50`                    |
| `space`   | `space-max-bx8000-nova.webp`              | `#3f64ff` | `#5fc5ff`                    |
| `eb`      | `ebcreate-bc-pro-2026-40000.webp`         | `#d73fff` | `#ec7cff`                    |
| `angel`   | `lost-angel-mate-50000.webp`              | `#3f77ff` | `#9e80ff`                    |
| `death`   | `death-row-vapes-lush-ice-5000.webp`      | `#bfff3f` | `#80ed7c`                    |
| `bugatti` | `aroma-king-bugatti-spaceship-17000.webp` | `#ff2c7a` | `#f88e83`                    |
| `bang`    | `bang-leader-32000.webp`                  | `#ff373d` | `#ffbc61`                    |

Las fotos son WebP 900×900 con alfa, 22–38 KB, recortadas de `fotos-trabajo/originales/` (la sombra gris del estudio se convirtió en sombra negra semitransparente). Las fotos de caja siguen siendo las de `assets/compras5/` y `photoBox` del catálogo.

## 3. Tipografía

### 3.1 Fuentes (decisión: B)

| Uso                                               | Fuente                          | Pesos                 |
| ------------------------------------------------- | ------------------------------- | --------------------- |
| Titulares (`display-*`) y precios                 | **Chakra Petch**, en mayúsculas | 600 / 700             |
| Todo lo demás (texto, botones, campos, metadatos) | **DM Sans**                     | 400 / 500 / 600 / 700 |

Prototipo de referencia: `docs/prototipos/hero-b.html`. La opción A (Big Shoulders Display) se descartó; su prototipo se retiró del repo y queda en el historial de git (commit `9b5432e`).

Chakra Petch tiene una geometría cuadrada que puede leerse como gamer o juvenil. Para compensarlo (riesgo legal, `PRODUCT.md`):

- Chakra Petch **solo** en titulares y precios; nunca en párrafos, botones, campos, avisos ni etiquetas.
- Textos de tono adulto y directo (§13).
- **Prohibidos los motivos gamer:** HUD, esquinas o marcos "de mira", glitch, scanlines, pixel art, textos "terminal", barras de vida o de energía, números en fuente LCD.
- El titular del hero no se parte nunca: `--hero-titulo: clamp(2.5rem, calc((100vw - 2rem) / 6.3), 11rem)`, porque "ATMÓSFERA." mide 6,01 em. Verificado de 320 a 1920 px sin palabras partidas ni tildes cortadas por la máscara (`.linea` con `padding-block: 0.26em 0.06em` y `margin-block` negativo igual).

Carga (TASK-002): woff2 **autoalojadas** en `assets/fuentes/` (subconjunto latino), `font-display: swap`, `preload` solo de Chakra Petch 700 y de DM Sans 400. Fallbacks con métricas ajustadas (`size-adjust`) para evitar saltos: `Arial` para la display, `system-ui` para el texto. Se elimina Google Fonts.

### 3.2 Escala

Display = Chakra Petch (tracking −0,035em); texto = DM Sans.

| Rol          | Fuente  | Tamaño                                             | Interlineado | Peso    | Uso                                                         |
| ------------ | ------- | -------------------------------------------------- | ------------ | ------- | ----------------------------------------------------------- |
| `display-xl` | display | `clamp(2.5rem, calc((100vw - 2rem) / 6.3), 11rem)` | 0,9          | 700     | Solo el titular del hero                                    |
| `display-l`  | display | `clamp(2.25rem, 6vw, 4.5rem)`                      | 0,92         | 700     | Título de página (Catálogo, Mayoristas, nombre en Producto) |
| `display-m`  | display | `clamp(1.75rem, 3.6vw, 2.75rem)`                   | 0,95         | 700     | Títulos de sección                                          |
| `display-s`  | display | `1.5rem`                                           | 1            | 700     | Nombre del producto en tarjeta y ficha                      |
| `precio`     | display | `1.125rem` (tarjeta) / `1.75rem` (producto)        | 1,2          | 600     | Precios, siempre `tabular-nums`                             |
| `cuerpo-l`   | texto   | `1.0625rem`                                        | 1,55         | 400     | Párrafos de introducción                                    |
| `cuerpo`     | texto   | `1rem`                                             | 1,5          | 400     | Texto general, campos (16 px: sin zoom en iOS)              |
| `control`    | texto   | `1rem`                                             | 1            | 600     | Botones, chips, pestañas                                    |
| `pequeño`    | texto   | `0.875rem`                                         | 1,45         | 400/500 | Metadatos, ayudas de campo, aviso legal                     |
| `mínimo`     | texto   | `0.75rem`                                          | 1            | 700     | **Solo** el contador del carrito                            |

Reglas: display siempre en mayúsculas con `text-wrap: balance`; texto corrido en minúsculas con `text-wrap: pretty` y medida de 60–70 caracteres. Nada menor de 12 px. Sin `letter-spacing` positivo en texto corrido; mayúsculas pequeñas no se usan como etiqueta sobre títulos.

## 4. Espaciado y rejilla

- Escala de 4 px: `--e-1` 4 · `--e-2` 8 · `--e-3` 12 · `--e-4` 16 · `--e-5` 24 · `--e-6` 32 · `--e-7` 48 · `--e-8` 64 · `--e-9` 96 · `--e-10` 128.
- Margen lateral: `clamp(16px, 4vw, 40px)`. Ancho máximo del contenido: 1240 px (hero hasta 1320 px).
- Ritmo entre secciones: `--e-9` en escritorio, `--e-8` en móvil. Más espacio encima de un título que debajo (`--e-6` arriba, `--e-4` abajo).
- Rejilla del catálogo: `repeat(auto-fill, minmax(260px, 1fr))` con `gap: var(--e-5)`; a 375 px, 2 columnas compactas (`minmax(156px, 1fr)`, `gap: var(--e-3)`).
- Áreas táctiles ≥ 44×44 px en todo control; en móvil, botones principales de 48 px de alto.

## 5. Radios, elevación y glow

| Token          | Valor  | Uso                                       |
| -------------- | ------ | ----------------------------------------- |
| `--radio-s`    | 8 px   | Campos, selects, chips de sabor           |
| `--radio-m`    | 14 px  | Tarjetas, ficha destacada, toasts         |
| `--radio-l`    | 22 px  | Panel del carrito, hoja inferior, modales |
| `--radio-pill` | 999 px | Botones, contador, insignias              |

Elevación (sombra con desplazamiento y desenfoque, nunca halo plano):

- `--elev-1` (tarjetas, ficha): `0 18px 40px -18px rgb(0 0 0 / 0.7)` + borde 1 px `--linea`.
- `--elev-2` (panel, modal, toast): `0 30px 80px -20px rgb(0 0 0 / 0.8)` + borde 1 px `--linea`.
- Sin `backdrop-filter`. Los overlays usan `rgb(3 7 13 / 0.72)` plano.

Glow (solo dispositivos):

- Foto: `filter: drop-shadow(0 28px 46px color-mix(in oklab, var(--glow) 38%, transparent))` (luz que cae, desplazada hacia abajo).
- Piso: elipse `radial-gradient(closest-side, color-mix(in oklab, var(--glow) 55%, transparent), transparent)` bajo el dispositivo, aplanada.
- Tarjeta: un pseudo-elemento con el piso del producto en `opacity: 0.55`; en hover sube a `1` (solo opacidad). Borde activo de la tarjeta seleccionada: 1 px `--glow`.

## 6. Movimiento

### 6.1 Principios

1. **Un solo momento coreografiado al entrar:** la entrada del hero del inicio. Después, el único movimiento continuo es la rotación de productos del hero (§6.4), que la persona puede pausar con su botón (ADR-034). Nada más entra "deslizándose" al hacer scroll.
2. El movimiento responde a una acción (agregar, filtrar, abrir, avanzar) o explica algo (la barra de Compra 5+). Si no, no se anima.
3. Solo `transform` y `opacity`. Las salidas duran ~70 % de las entradas.
4. El contenido es visible sin JS; la animación parte de un estado ya visible o con respaldo de tiempo (1,5 s).
5. `prefers-reduced-motion: reduce` → sin desplazamientos, sin neblina en movimiento, sin vuelo al carrito; los cambios de estado siguen siendo visibles (cortes o fundidos de ≤ 150 ms).

### 6.2 Duraciones (`DURACION` en `js/motion.js`, segundos)

| Nombre    | Valor | Uso                                                  |
| --------- | ----- | ---------------------------------------------------- |
| `presion` | 0.12  | Presión de botón (CSS)                               |
| `rapida`  | 0.18  | Hover (CSS), salida de toast, cambio de chip         |
| `base`    | 0.32  | Entrada de toast, fundido de foto dispositivo/caja   |
| `panel`   | 0.42  | Apertura del panel del carrito y de la hoja inferior |
| `media`   | 0.5   | Flip de filtros, modal, barra de Compra 5+           |
| `vuelo`   | 0.7   | Producto que vuela al carrito                        |
| `entrada` | 0.9   | Caracteres del titular del hero                      |
| `larga`   | 1.1   | Dispositivo del hero                                 |

### 6.3 Curvas (`CURVA` en `js/motion.js`)

| Nombre   | GSAP           | CSS equivalente                  | Uso                                            |
| -------- | -------------- | -------------------------------- | ---------------------------------------------- |
| `salida` | `expo.out`     | `cubic-bezier(0.16, 1, 0.3, 1)`  | Entradas con presencia (hero, vuelo, panel)    |
| `suave`  | `power3.out`   | `cubic-bezier(0.33, 1, 0.68, 1)` | Entradas de UI (toast, modal, textos del hero) |
| `sale`   | `power2.in`    | `cubic-bezier(0.55, 0, 1, 0.45)` | Salidas (cerrar panel, toast, modal)           |
| `cambio` | `power2.inOut` | `cubic-bezier(0.65, 0, 0.35, 1)` | Flip (reordenar), barra de progreso            |
| `vaiven` | `sine.inOut`   | —                                | Bucles de la neblina                           |
| `rebote` | `back.out(2)`  | —                                | Solo el contador del carrito al sumar          |

Hover y presión son CSS: `transition: background-color, border-color, color 160ms ease` y `transform: scale(0.97)` en `:active` (120 ms).

### 6.4 Qué se anima (y con qué helper)

| Elemento                       | Animación                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Helper de `js/motion.js`                                   | Reducido                                                         |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ---------------------------------------------------------------- |
| Hero (inicio)                  | Timeline: capas de neblina `autoAlpha 0→1` (1,4 s, `suave`, stagger 0,08) en 0 s; caracteres del titular `yPercent 110→0` (`entrada`, `salida`, stagger 0,022) en 0,1 s; dispositivo `y 70→0, scale .94→1, autoAlpha` (`larga`, `salida`) en 0,32 s; piso `scaleX .4→1` en 0,4 s; textos y ficha `y 18→0, autoAlpha` (0,6 s, `suave`, stagger 0,07) en 0,72 s. Total ≈ 1,45 s.                                                                                                                                         | `entradaHero(raiz)`                                        | Todo visible, sin split                                          |
| Neblina                        | Bucle por capa: `xPercent ±9`, `yPercent ±6`, `scaleX 1.08`, `opacity 1↔.55`, 16–34 s, `vaiven`, yoyo; se pausa fuera de pantalla y con la pestaña oculta.                                                                                                                                                                                                                                                                                                                                                             | `neblina(raiz)`                                            | Quieta a `opacity .75`                                           |
| Cambio de producto del hero    | Cada 4,5 s, entre neblina: la foto sale (`autoAlpha → 0`, `y −14`, `scale .94`), `aplicar()` cambia datos y `--glow` con todo apagado y entra la siguiente, visible desde `scale .86` para no registrarse como LCP. El mouse encima no la detiene (ADR-034). Se pausa con el botón visible (rotación, video y neblina, hasta que la persona reanude), con foco de teclado en los controles, con la pestaña oculta, con el hero fuera de pantalla o con un diálogo abierto. Un arrastre en curso solo aplaza el cambio. | `cambioHero({ sale, entra, color, velo, texto, aplicar })` | Sin rotación automática; los controles cambian con corte directo |
| Vuelo al carrito               | Copia de la foto (`position: fixed`) de la tarjeta al botón del carrito: `x/y/scale` con `Flip.fit`, `vuelo`, `salida`, y `autoAlpha → 0` en el último 30 %. Al llegar, el contador hace `scale 1→1.25→1` (`rebote`, 0,35 s).                                                                                                                                                                                                                                                                                          | `volarAlCarrito(img, destino)`                             | Sin vuelo; solo el contador cambia y sale el toast               |
| Filtros del catálogo           | `Flip.getState` → filtrar → `Flip.from` (`media`, `cambio`, `absolute`); entran con `autoAlpha 0→1, scale .96→1`, salen con `autoAlpha → 0` (`rapida`).                                                                                                                                                                                                                                                                                                                                                                | `reordenarConFlip(items, cambiar)`                         | Corte directo                                                    |
| Panel del carrito (escritorio) | `xPercent 100→0` (`panel`, `salida`); fondo `autoAlpha 0→1`. Cierre `sale`, 0,3 s.                                                                                                                                                                                                                                                                                                                                                                                                                                     | `abrirPanel(panel)` / `cerrarPanel(panel)`                 | Fundido de 0,15 s                                                |
| Hoja inferior (móvil)          | `yPercent 100→0` (`panel`, `salida`); arrastre hacia abajo para cerrar (umbral 30 % o velocidad).                                                                                                                                                                                                                                                                                                                                                                                                                      | mismos helpers                                             | Fundido de 0,15 s                                                |
| Toast                          | Entra `y 16→0, autoAlpha` (`base`, `suave`); dura 3,2 s (6 s si es error); sale `autoAlpha → 0, y 8` (`rapida`, `sale`). Máximo 2 visibles.                                                                                                                                                                                                                                                                                                                                                                            | `toast(texto, { tipo })`                                   | Aparece y se va sin desplazamiento                               |
| Modal (edad, confirmaciones)   | Fondo `autoAlpha`; caja `y 24→0, scale .98→1, autoAlpha` (`media`, `suave`). Foco atrapado; Esc cierra (salvo verificación de edad).                                                                                                                                                                                                                                                                                                                                                                                   | `abrirModal(dialogo)` / `cerrarModal(dialogo)`             | Fundido de 0,15 s                                                |
| Foto dispositivo/caja          | Fundido cruzado de opacidad entre las dos fotos (`base`).                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `cruzar(a, b)`                                             | Corte directo                                                    |
| Compra 5+ del inicio           | Ola de las 5 unidades cuando la escena entra a pantalla: `translateY(-14px)`, 1,1 s, 4 pasadas de ida y vuelta, 120 ms entre unidades, una sola vez y menos de 5 s (CSS, solo `transform`).                                                                                                                                                                                                                                                                                                                            | clase `.compra5-ola`                                       | Sin animación; todo visible                                      |

**No se anima:** secciones al hacer scroll, tarjetas al cargar, encabezados, el pie, iconos en hover, el formulario, precios ni el logo.

### 6.5 ScrollTrigger: un solo momento (solo en el inicio)

1. **El hero cede el paso.** Al bajar desde el hero, el dispositivo sube a la mitad de la velocidad del scroll (`y` hasta −12 %) y la neblina se apaga (`autoAlpha 1→.3`), con `scrub: 0.6` entre `top top` y `bottom top` del hero. _Justificación:_ mantiene el producto como protagonista mientras aparece el contenido y conecta la entrada con el resto de la página sin revelar nada nuevo.

Se crea con `momentoScroll('hero', raiz)` dentro de `gsap.matchMedia()`; en reducido no existe. Compra 5+ salió del scroll por decisión del dueño (ADR-037).

### 6.6 Carga de GSAP y presupuesto

- Autoalojado en `js/vendor/` (`js/vendor/VENDOR.md`), importmap en cada página de la tienda, sin CDN. El panel no carga GSAP.
- **Carga diferida de `js/motion.js` y GSAP (decisión del dueño, TASK-004):** fuera del inicio, ninguna página importa `motion.js` de forma estática. `js/tienda/panel-carrito.js` lo pide con `import()` en `requestIdleCallback` después de `load`, o en la primera interacción que lo necesite (abrir el carrito o el menú, vaciar, volar, toast). Si no llega en **400 ms** (red lenta, bloqueador, error en `/js/vendor/`), se usa un respaldo local sin animación: el panel, los modales y los avisos funcionan igual y el siguiente intento vuelve a pedir el módulo. Dentro de `motion.js`, `gsap` también se pide con `import()` protegido: sin GSAP, cada helper usa su versión con clases CSS o el estado final directo.
- **Inicio:** es la única página que puede cargar `motion.js` (y con él `gsap`, 28,4 KB) antes de `load`, para la entrada del hero. `SplitText` (3,6 KB) se pide con `import()` dentro de `entradaHero`.
- **Diferido:** `Flip` (9,7 KB) con `import()` dentro de `reordenarConFlip`; `ScrollTrigger` (18 KB) solo en el inicio, en `requestIdleCallback` después de `load`.
- Presupuesto: **JS inicial ≤ 60 KB gzip por página** (GSAP incluido si la página lo carga antes de `load`), medido por `tests/presupuesto.test.mjs`. Excepción posible **solo en el inicio, hasta 65 KB**, si tras recortar el JS viejo no cabe en 60, y solo si el LCP no depende de GSAP, el hero se ve completo sin JS y la entrada coreografiada solo lo realza. **LCP < 2,5 s** en gama media (Moto G Power con 4G lento en Lighthouse), **Lighthouse móvil rendimiento ≥ 90**. El LCP del inicio es la foto del dispositivo (`fetchpriority="high"` + `preload`).

### 6.7 View Transitions entre páginas

- `@view-transition { navigation: auto; }` dentro de `@media (prefers-reduced-motion: no-preference)`.
- Nombres compartidos: `cabecera` (la cabecera no parpadea; TASK-001) y `foto-<id>` en la foto del producto (TASK-007): se asigna con JS **solo** a la tarjeta en la que se hizo clic (evento `pageswap`) y en la página de producto a su foto principal. Como la página de producto pinta la foto después de cargar el catálogo, la TASK-007 debe dejar la foto en el HTML inicial (o retrasar el primer pintado con `<link rel="expect" blocking="render">`) para que la transición encuentre el elemento.
- Duración del fundido raíz: 0,25 s; la foto: 0,45 s con `cubic-bezier(0.16, 1, 0.3, 1)`.
- Navegadores sin soporte: navegación normal (sin polyfill).

### 6.8 API de `js/motion.js` (TASK-003)

```js
export const CURVA, DURACION;                       // §6.2 y §6.3
export function reducido(): boolean;                // estado actual de prefers-reduced-motion
export function entradaHero(raiz): Promise<() => void>;
export function neblina(raiz): () => void;
export function volarAlCarrito(img, destino): Promise<void>;
export function reordenarConFlip(items, cambiar: () => void): Promise<void>;
export function abrirPanel(panel) / cerrarPanel(panel): Promise<void>;
export function toast(texto, { tipo = 'info' | 'exito' | 'error' }): void;
export function abrirModal(dialogo) / cerrarModal(dialogo): Promise<void>;
export function progreso(barra, valor /* 0..1 */): void;
export function cruzar(a, b): Promise<void>;
export function cambioHero({ sale, entra, color, velo, texto, aplicar }): Promise<void>;
export function momentoScroll(nombre: 'hero', raiz): Promise<() => void>;
```

Las demás tareas solo llaman estas funciones. Ningún otro archivo importa `gsap`. Para pausar la neblina se despacha sobre su raíz el evento `neblina:pausa` con `detail: { pausada }` (ADR-034).

## 7. Fondo "neblina" del hero

- Contenedor `.neblina` (`position: absolute; inset: 0; z-index: -1; pointer-events: none`) con fondo `radial-gradient(120% 70% at 50% 110%, var(--noche-800), var(--noche-950) 70%)`.
- **5 capas** `.capa`: franjas elípticas muy alargadas (160 % del ancho; 20–34 % del alto; proporción ≥ 4:1, son estratos de niebla, **no** manchas redondas), `radial-gradient(closest-side, color, transparent)`:

| Capa | Posición (top / alto) | Color                  |
| ---- | --------------------- | ---------------------- |
| 5    | 2 % / 20 %            | `--azul-hondo` al 22 % |
| 2    | 12 % / 26 %           | `--hielo` al 16 %      |
| 1    | 30 % / 34 %           | `--glow` al 42 %       |
| 3    | 48 % / 30 %           | `--azul-hondo` al 34 % |
| 4    | 66 % / 22 %           | `--glow` al 26 %       |

- Grano: `::after` con ruido SVG (`feTurbulence`, 160 px, `opacity: 0.07`), estático, para que los degradados no se vean digitales.
- Movimiento: `neblina(raiz)` (§6.4). `will-change: transform, opacity` solo en `.capa`. Sin `filter: blur`.
- El color cambia con `--glow` del producto destacado; el cambio se hace con todo en `autoAlpha 0` (nunca se anima el color).
- Rendimiento: 5 capas compuestas; pausa con `IntersectionObserver` (hero fuera de pantalla) y `visibilitychange`.
- **Video de neblina (ADR-032):** clips en `assets/video/` (600×338 y 270×480, WebM y H.264, sin audio, póster WebP) detrás de las capas, opacos y teñidos con `--glow` por un `multiply` dentro de su propio grupo aislado; nunca con blend contra la página. Empiezan después de `load`. Su resolución es intencional: por debajo del área de la foto del hero, su primer cuadro no compite por el LCP. Con reduced motion, sin GSAP o con ahorro de datos solo se muestra el póster.

## 8. Matriz de estados

Todo control interactivo tiene los 6 estados. Foco común: `outline: 2px solid var(--hielo); outline-offset: 3px` en `:focus-visible` (nunca `outline: none` sin reemplazo).

| Control                          | Default                                                                         | Hover                                  | Focus-visible                  | Active       | Disabled                                                                       | Cargando                                                                           |
| -------------------------------- | ------------------------------------------------------------------------------- | -------------------------------------- | ------------------------------ | ------------ | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| Botón primario                   | fondo `--hielo`, texto `--sobre-hielo`                                          | fondo `--hielo-hover`                  | anillo hielo                   | `scale(.97)` | fondo `--noche-700`, texto `--texto-3`, borde `--linea`, `cursor: not-allowed` | `aria-busy="true"`: texto transparente + spinner 18 px `--sobre-hielo`; ancho fijo |
| Botón secundario                 | borde `--borde-control`, transparente                                           | borde `--texto-2`, fondo `--texto` 6 % | anillo hielo                   | `scale(.97)` | igual que primario deshabilitado                                               | spinner `--texto`                                                                  |
| Botón WhatsApp                   | fondo `--whatsapp`, texto `--sobre-hielo`, ícono                                | fondo 10 % más claro                   | anillo hielo                   | `scale(.97)` | oculto si no hay número (aviso en su lugar)                                    | — (es un enlace)                                                                   |
| Botón ícono (carrito, cerrar, ±) | 44×44, borde `--borde-control`                                                  | fondo `--noche-700`                    | anillo hielo                   | `scale(.94)` | `opacity .4`                                                                   | —                                                                                  |
| Chip de sabor / filtro           | borde `--borde-control`, fondo `--noche-800`                                    | borde `--texto-2`                      | anillo hielo                   | —            | tachado + "Agotado" (`--error`), no seleccionable                              | —                                                                                  |
| Chip seleccionado                | fondo `--hielo`, texto `--sobre-hielo`                                          | —                                      | anillo hielo                   | —            | —                                                                              | —                                                                                  |
| Campo de texto                   | borde `--borde-control`, fondo `--noche-800`                                    | borde `--texto-2`                      | borde `--hielo` + anillo       | —            | fondo `--noche-700`, texto `--texto-3`                                         | —                                                                                  |
| Campo con error                  | borde `--error` + mensaje debajo con ícono, `aria-invalid` y `aria-describedby` |                                        |                                |              |                                                                                |                                                                                    |
| Stepper de cantidad              | − / valor / +; valor `tabular-nums`                                             |                                        | anillo en cada botón           |              | − deshabilitado en el mínimo, + en el máximo con texto "Máximo 10 por sabor"   | —                                                                                  |
| Enlace de texto                  | `--texto`, subrayado 1 px con `text-underline-offset: 3px`                      | color `--hielo`                        | anillo hielo                   | —            | —                                                                              | —                                                                                  |
| Tarjeta de producto              | borde `--linea`, piso al 55 %                                                   | fondo `--noche-700`, piso al 100 %     | anillo en el enlace del nombre | —            | "Agotado" (todos los sabores): foto al 50 %, botón deshabilitado               | esqueleto (§9)                                                                     |

Formularios: validación al salir del campo y al enviar; el primer error recibe el foco; los mensajes dicen el problema y cómo corregirlo ("El celular debe tener 10 dígitos y empezar por 3").

## 9. Inventario de componentes

| Componente                        | Dónde                         | Notas                                                                                                                                                                                                                                                                                                                                                                              |
| --------------------------------- | ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cabecera                          | todas                         | Logo, nav (Catálogo, Mayoristas, Cómo comprar), insignia 18+, ícono de WhatsApp (enlace `wa.me` con `aria-label="Escríbenos por WhatsApp (abre en otra pestaña)"`, oculto sin número), botón carrito con contador. Fija arriba, 64 px en móvil / 72 px en escritorio, fondo `--noche-900` al 92 % (sin blur). En móvil: logo + WhatsApp + buscar + carrito; la nav pasa a un menú. |
| Botón carrito + contador          | cabecera                      | Destino del vuelo. Contador oculto en 0.                                                                                                                                                                                                                                                                                                                                           |
| Panel del carrito / hoja inferior | todas                         | Escritorio: panel derecho de 420 px. Móvil: hoja inferior al 88 % de alto con asa. Líneas, total, "Hacer pedido" (→ `/pedido`), vacío con acción.                                                                                                                                                                                                                                  |
| Línea de carrito                  | panel, pedido                 | Miniatura con glow, nombre, sabor, modalidad (Catálogo / Compra 5+), stepper, quitar.                                                                                                                                                                                                                                                                                              |
| Ficha destacada                   | hero                          | Producto que muestra la rotación (`REFERENCIAS_HERO` en `js/tienda/hero-referencias.js`, solo con stock). Marca · puffs, nombre (display-s), precio, "Agregar" (abre selector de sabor si hay más de uno con stock). Con 1 referencia queda fija; con 0, composición de marca sin ficha ni "Agotado". Sin `aria-live`: no anuncia cada cambio.                                     |
| Tarjeta de producto               | catálogo, inicio              | Foto recortada con piso de su glow, marca, nombre, puffs, precio, "Desde $X por mayor" si existe en Compra 5+, enlace a `/producto/<slug>`. Sin selects dentro de la tarjeta.                                                                                                                                                                                                      |
| Chips de filtro                   | catálogo                      | Marca y puffs (rangos). Con contador de resultados `aria-live`.                                                                                                                                                                                                                                                                                                                    |
| Buscador                          | catálogo, cabecera móvil      | Campo con ícono; filtra en vivo; sin resultados → mensaje y "Ver todo".                                                                                                                                                                                                                                                                                                            |
| Selector de sabor                 | producto                      | Chips con disponibilidad real: disponible / "Quedan N" (`--aviso`, solo si el stock público ≤ 3) / "Agotado". Preselecciona el **primer sabor con stock**.                                                                                                                                                                                                                         |
| Stepper                           | producto, carrito, mayoristas | Mínimo, máximo y texto del límite.                                                                                                                                                                                                                                                                                                                                                 |
| Interruptor dispositivo/caja      | producto                      | Dos botones con `aria-pressed`; fundido cruzado.                                                                                                                                                                                                                                                                                                                                   |
| Pasos "Cómo comprar"              | inicio                        | 3 pasos reales del proceso (es una secuencia: aquí sí se numera).                                                                                                                                                                                                                                                                                                                  |
| Toast                             | todas                         | Abajo al centro en móvil (sobre la barra segura), abajo a la derecha en escritorio; `role="status"`.                                                                                                                                                                                                                                                                               |
| Modal / diálogo                   | edad, vaciar carrito          | `<dialog>` nativo con helpers; verificación de edad persistente (TASK-001).                                                                                                                                                                                                                                                                                                        |
| Aviso en línea                    | pedido, producto              | Éxito / aviso / error con ícono y texto; nunca solo color.                                                                                                                                                                                                                                                                                                                         |
| Esqueleto                         | catálogo, producto            | Bloques `--noche-800` con brillo por `opacity` (no por posición); mientras carga `site-config`.                                                                                                                                                                                                                                                                                    |
| Error de carga                    | catálogo, producto            | "No pudimos cargar el catálogo." + "Reintentar".                                                                                                                                                                                                                                                                                                                                   |
| Confirmación del pedido           | pedido                        | Código `NV-…` en display-m con botón copiar, resumen, **botón WhatsApp protagonista** (ancho completo, 56 px).                                                                                                                                                                                                                                                                     |
| Pie                               | todas                         | Logo, 18+, Guacarí, enlaces a Privacidad, WhatsApp e Instagram.                                                                                                                                                                                                                                                                                                                    |
| Botón WhatsApp flotante           | todas menos `/pedido`         | 56×56, fondo `--whatsapp`, ícono `--sobre-hielo`, abajo a la derecha sobre el área segura (ADR-031). Se oculta en `/pedido`, sin número y con el carrito, el menú o un modal abiertos; sube sobre la barra fija de producto. Estados §8 del botón WhatsApp.                                                                                                                        |

## 10. Íconos

SVG propios en línea, rejilla de 24 px, trazo 1,8 px, `stroke-linecap: round`, `currentColor`, en `js/tienda/iconos.js` (o `<symbol>` en el parcial de la cabecera): bolsa, buscar, cerrar, menos, más, whatsapp, instagram, check, alerta, copiar, flecha-atrás (solo "Volver"), pausa y reproducir (controles del hero). **Prohibidos** glifos Unicode o emoji como íconos (⌕ ♧ ⌂ ▦ ◈ ✦ ◉ 🔒) y flechas decorativas en botones.

## 11. Rutas

| Ruta               | Archivo fuente (TASK-001)                 | Contenido                                                                                         |
| ------------------ | ----------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `/`                | `paginas/inicio.html`                     | Hero, marcas, 4–6 destacados (orden del catálogo, solo con stock), banner Compra 5+, Cómo comprar |
| `/catalogo`        | `paginas/catalogo.html`                   | Filtros por marca y puffs, buscador, rejilla                                                      |
| `/producto/<slug>` | `paginas/producto.html` (reescritura 200) | Fotos dispositivo/caja, sabores con disponibilidad, descripción, agregar                          |
| `/mayoristas`      | `paginas/mayoristas.html`                 | Compra 5+ con barra de progreso                                                                   |
| `/pedido`          | `paginas/pedido.html`                     | Formulario y confirmación                                                                         |
| `/privacidad`      | `paginas/privacidad.html`                 | Política de datos                                                                                 |
| 404                | `paginas/404.html`                        | Página propia con enlaces al catálogo                                                             |
| `/admin.html`      | sin cambios                               | Panel                                                                                             |

- `slug` = `slugProducto(marca, modelo)` en `js/comun/formato.js` (kebab, sin tildes, p. ej. `lost-mary-mo5000`); probado con `node:test`.
- **Enlaces viejos `/#producto-<id>` y `/#compra5-<id>`:** el fragmento `#` nunca llega al servidor, así que **no** se pueden redirigir en Netlify. Un script mínimo en `/` (antes de pintar) lee `location.hash` y hace `location.replace('/producto/<slug>')` o `'/mayoristas#<id>'`. Las rutas viejas sin hash (`/index.html`) sí van en `_redirects` con 301.
- Carrito: panel lateral en escritorio y hoja inferior en móvil en todas las páginas; el estado sigue en `localStorage` como hoy.

## 12. Wireframes

Escritorio a la izquierda (1440), móvil (375) a la derecha o debajo. `[ ]` = botón, `( )` = chip, `▓` = foto del dispositivo, `~` = neblina.

### 12.1 Inicio `/`

```text
┌───────────────────────────────────────────────────────────┐   ┌──────────────────────┐
│ NEBLUA tienda    Catálogo  Mayoristas  Cómo comprar  18+ ◯│   │ NEBLUA tienda  ⌕  ◯ 2│
│~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~│   │~~~~~ OTRA ~~~~~~~~~~~│
│        O T R A        ▓▓▓                                 │   │~~ ATMÓSFERA. ~~~~~~~~│
│   A T M Ó S ▓▓▓▓▓ F E R A .                               │   │        ▓▓▓▓          │
│              ▓▓▓▓▓      (dispositivo delante del título)  │   │        ▓▓▓▓          │
│~~~~~~~~~~~~~~ ▓▓▓▓▓ ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~│   │~~~~~~~ ▓▓▓▓ ~~~~~~~~~│
│ Elige tu referencia…   ═══piso═══   ┌ EBCREATE · 40K ────┐│   │ ┌ EBCREATE · 40K ──┐ │
│ [Ver catálogo] [Compra 5+]          │ BC PRO 2026 $45.000││   │ │ BC PRO  [Agregar]│ │
│                                     │          [Agregar] ││   │ └──────────────────┘ │
├───────────────────────────────────────────────────────────┤   │ Elige tu referencia… │
│ MARCAS  LOST MARY · SNOOPY · SPACE MAX · EBCREATE · …     │   │ [   Ver catálogo   ] │
│ (fila de marcas tipográfica, enlaces a /catalogo?marca=)  │   ├──────────────────────┤
├───────────────────────────────────────────────────────────┤   │ MARCAS (desliza →)   │
│ DESTACADOS                                  Ver todo      │   ├──────────────────────┤
│ ┌───┐ ┌───┐ ┌───┐ ┌───┐  (4–6, solo con stock)            │   │ DESTACADOS           │
│ │▓▓ │ │▓▓ │ │▓▓ │ │▓▓ │                                   │   │ ┌───┐┌───┐           │
│ └───┘ └───┘ └───┘ └───┘                                   │   │ └───┘└───┘ (2 col)   │
├───────────────────────────────────────────────────────────┤   ├──────────────────────┤
│ COMPRA 5+   ▓▓▓▓▓ (5 unidades, ola corta)                 │   │ COMPRA 5+  ▓▓▓▓▓     │
│ Desde 5 de la misma referencia.  [Ver precios por mayor]  │   │ [Ver precios]        │
├───────────────────────────────────────────────────────────┤   ├──────────────────────┤
│ CÓMO COMPRAR  1 Elige  →  2 Registra  →  3 Paga y recibe  │   │ 1 / 2 / 3 apilados   │
├───────────────────────────────────────────────────────────┤   ├──────────────────────┤
│ pie: NEBLUA · 18+ · Guacarí · Privacidad · Instagram      │   │ pie                  │
└───────────────────────────────────────────────────────────┘   └──────────────────────┘
```

### 12.2 Catálogo `/catalogo`

```text
┌ cabecera ─────────────────────────────────────────────────┐   ┌ cabecera ────────────┐
│ CATÁLOGO                              9 referencias       │   │ CATÁLOGO             │
│ [⌕ Busca marca, modelo o sabor                        ]   │   │ [⌕ Buscar          ] │
│ Marca: (Todas)(Lost Mary)(Snoopy)(Space Max)(…)           │   │ (Marca ▾) (Puffs ▾)  │
│ Puffs: (Todos)(≤ 8K)(9K–20K)(> 20K)       [Limpiar]       │   │ 9 referencias        │
│ ┌─────┐ ┌─────┐ ┌─────┐ ┌─────┐                           │   │ ┌────────┐┌────────┐ │
│ │ ▓▓▓ │ │ ▓▓▓ │ │ ▓▓▓ │ │ ▓▓▓ │  ← reordena con Flip      │   │ │  ▓▓▓   ││  ▓▓▓   │ │
│ │LOST MARY      │ …                                       │   │ │OS5000  ││BX8000  │ │
│ │OS5000  5K     │                                         │   │ │$31.000 ││$25.000 │ │
│ │$31.000  Desde $25.000 x5+                               │   │ └────────┘└────────┘ │
│ └─────┘ └─────┘ └─────┘ └─────┘                           │   │ (sin resultados:     │
│ Sin resultados → "No hay referencias con ese filtro" [Ver todo]│ │  mensaje + Ver todo) │
└───────────────────────────────────────────────────────────┘   └──────────────────────┘
```

### 12.3 Producto `/producto/<slug>`

```text
┌ cabecera ─────────────────────────────────────────────────┐   ┌ cabecera ────────────┐
│ ← Catálogo                                                │   │ ← Catálogo           │
│ ~~~~~~~~~~~~~~~~~~~~~~~~~~~ │ LOST MARY · 5.000 puffs      │   │ ~~~~~ ▓▓▓▓ ~~~~~~~~~ │
│ ~~~~~~~~ ▓▓▓▓▓ ~~~~~~~~~~~~ │ OS5000           (display-l) │   │ [Dispositivo][Caja]  │
│ ~~~~~~~~ ▓▓▓▓▓ ~~~~~~~~~~~~ │ $31.000                      │   │ LOST MARY · 5K       │
│ ═════════piso══════════════ │ Sabor                        │   │ OS5000     $31.000   │
│ [Dispositivo] [Caja]        │ (Mary Dream)(Blue Razz Ice)  │   │ Sabor (chips)        │
│                             │ (Mexican Mango · Quedan 2)   │   │ Cantidad [−] 1 [+]   │
│                             │ (Strawberry Mango · Agotado) │   │ ┌──────────────────┐ │
│                             │ Cantidad [−] 1 [+]           │   │ │[ Agregar $31.000]│ │ ← barra fija
│                             │ [ Agregar al carrito ]       │   │ └──────────────────┘ │
│                             │ ¿5 o más? Desde $25.000 c/u  │   │ Descripción          │
│                             │ Descripción · Contiene nicotina │ │ Aviso nicotina       │
└───────────────────────────────────────────────────────────┘   └──────────────────────┘
```

### 12.4 Mayoristas `/mayoristas`

```text
┌ cabecera ─────────────────────────────────────────────────┐   ┌ cabecera ────────────┐
│ COMPRA 5+                                                 │   │ COMPRA 5+            │
│ Precio por mayor desde 5 unidades de la misma referencia, │   │ Reglas en 2 líneas   │
│ en sabores surtidos. Específicos: por WhatsApp.           │   ├──────────────────────┤
│ ┌───────────────────────────────────────────────────────┐ │   │ ┌──────────────────┐ │
│ │ ▓▓▓  LOST MARY OS5000   $25.000 c/u (normal $31.000)  │ │   │ │ ▓▓ OS5000 $25.000│ │
│ │ Sabores surtidos según disponibilidad.                │ │   │ │ Surtido          │ │
│ │ Unidades  [−] 5 [+]                                   │ │   │ │ Unidades [−] 5 [+]│ │
│ │ $125.000                  [Agregar 5 al carrito]      │ │   │ │ [Agregar 5]      │ │
│ └───────────────────────────────────────────────────────┘ │   │ └──────────────────┘ │
│ (una tarjeta por referencia de Compra 5+)                 │   │ …                    │
│ ¿Sabores específicos o varias referencias? [Cotizar]      │   │ [Cotizar WhatsApp]   │
└───────────────────────────────────────────────────────────┘   └──────────────────────┘
```

### 12.5 Pedido `/pedido` (formulario y confirmación)

```text
┌ cabecera ─────────────────────────────────────────────────┐   ┌ cabecera ────────────┐
│ TU PEDIDO                                                 │   │ TU PEDIDO            │
│ ┌ Datos ──────────────────────────┐ ┌ Resumen ─────────┐  │   │ Resumen (plegable)   │
│ │ Nombre        [                ]│ │ ▓ OS5000 ×2      │  │   │ Total $62.000        │
│ │ Celular       [                ]│ │ ▓ BX8000 ×5 (5+) │  │   │ Nombre  [          ] │
│ │ Ciudad        [                ]│ │ Total  $187.000  │  │   │ Celular [          ] │
│ │ Dirección     [                ]│ │ Envío: lo pagas  │  │   │ Ciudad  [          ] │
│ │ Barrio (opc.) [                ]│ │ al recibir       │  │   │ Dirección [        ] │
│ │ ☐ Soy mayor de 18  ☐ Privacidad │ └──────────────────┘  │   │ ☐ 18+  ☐ Privacidad  │
│ │ [Turnstile]                     │                       │   │ [Turnstile]          │
│ │ [ Registrar mi pedido ] (cargando: spinner)             │   │ [Registrar pedido]   │
│ └─────────────────────────────────┘                       │   └──────────────────────┘
├─ confirmación (misma ruta, otro estado) ──────────────────┤   ┌──────────────────────┐
│ ✓ Pedido registrado                                       │   │ ✓ Pedido registrado  │
│ NV-261030-7B9DE6  [Copiar]           (display-m)          │   │ NV-261030-7B9DE6 [⧉] │
│ Reservamos tu stock por 24 horas.                         │   │ Reservado 24 h       │
│ [ ███  Enviar mi pedido por WhatsApp  ███ ] (56 px, verde)│   │ [█ Enviar por WA █]  │
│ Te responderemos con los datos de pago (Nequi o Bre-B).   │   │ Pasos siguientes     │
│ Resumen de ítems · Seguir viendo productos                │   │                      │
└───────────────────────────────────────────────────────────┘   └──────────────────────┘
```

### 12.6 Privacidad y 404

```text
┌ cabecera ─────────────────────────────┐   ┌ cabecera ─────────────────────────────┐
│ PRIVACIDAD                            │   │ ~~~~~~~~~~~~~~~ neblina quieta ~~~~~~~│
│ Texto legal en columna de 65 ch,      │   │ 404                                   │
│ con títulos display-m y anclas.       │   │ Esta página se perdió en la niebla.   │
│ (texto actual sin la mención a        │   │ [Ver catálogo]  [Ir al inicio]        │
│  "comprobantes que adjuntes")         │   │                                       │
└───────────────────────────────────────┘   └───────────────────────────────────────┘
```

### 12.7 Panel del carrito

```text
Escritorio (panel derecho 420 px)              Móvil (hoja inferior 88 %)
┌──────────────────────────────┐               ┌──────────────────────┐
│ Tu carrito (3)          [×]  │               │        ───           │ ← asa
│ ▓ OS5000 · Mary Dream        │               │ Tu carrito (3)   [×] │
│   Catálogo   [−] 2 [+] $62.000│              │ ▓ OS5000 ×2  $62.000 │
│ ▓ BX8000 · surtido (5+)      │               │ ▓ BX8000 ×5  $…      │
│   ███████████ precio por mayor│              │ ──────────────────── │
│ ──────────────────────────── │               │ Total       $187.000 │
│ Total             $187.000   │               │ [   Hacer pedido   ] │
│ [      Hacer pedido      ]   │               └──────────────────────┘
│ Vaciar carrito               │
└──────────────────────────────┘
Vacío: "Tu carrito está vacío." + [Ver catálogo]
```

## 13. Voz y límites

- Español de Colombia, directo, de adulto a adulto. Los textos nuevos de la Fase 2 (párrafo del hero, Cómo comprar, 404) son **borradores** aprobados por el dueño; el cliente los valida en staging. Los botones nombran la acción ("Agregar al carrito", "Registrar mi pedido", "Enviar mi pedido por WhatsApp").
- Vender sin mentir: precios, stock y "Quedan N" salen del servidor; sin reseñas, contadores, testimonios ni urgencia inventada.
- Nada que apele a menores: sin caricaturas propias, colores infantiles ni lenguaje juvenil. Las fotos de los productos se muestran como son; en el hero y en destacados se prefieren dispositivos sin personajes en el empaque.
- El aviso "Contiene nicotina, sustancia adictiva. Solo mayores de 18." aparece una vez por página de producto, en el pie y en el pedido; no se repite en cada tarjeta.
- No se copian motivos gráficos de las marcas vendidas (por ejemplo, los hexágonos de Lost Angel).
