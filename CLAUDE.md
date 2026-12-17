# CLAUDE.md — NEBLUA VAPE

Contexto y reglas para cualquier asistente que trabaje en este repositorio. Idioma de trabajo: español (Colombia).

## Qué es

Tienda web de catálogo para un negocio de vapeadores de Guacarí (Valle del Cauca, Colombia). El cliente arma un carrito, el servidor crea un pedido y la venta se cierra **manualmente por WhatsApp** (pago anticipado por Nequi o Bre-B, verificado por el dueño). Producto restringido a mayores de 18 años.

Nombre público: **NEBLUA VAPE** (ADR-035). Repositorio privado: `Heiner1905/Neblua_Vape` (ramas `main` y `dev`; se trabaja en `dev`).

**Estado:** Fases 1, 1.5 y 2 cerradas. **Producción provisional publicada el 2026-11-12 en `aesthetic-muffin-79a834` (ADR-038)**; falta que el cliente cargue Ajustes, catálogo, precios y stock, la prueba punta a punta y la mudanza a su cuenta (`docs/MUDANZA.md`). **Punto de partida para retomar: `docs/ESTADO-PROYECTO.md`**; operación en `docs/OPERACION.md`. No afirmar que la tienda acepta pedidos reales sin comprobarlo en el sitio publicado.

## Stack

- HTML + CSS + JavaScript vanilla con **ES modules, sin build** (ADR-010). Sin frameworks. Única librería de frontend aprobada: **GSAP 3.15.0** autoalojada en `js/vendor/` (Fase 2).
- Backend: **Netlify Functions** (Node, ESM) + **Netlify Blobs** (`@netlify/blobs`).
- Desarrollo local: `netlify dev` (los ES modules no cargan desde `file://`).
- Calidad: ESLint (flat config) + Prettier. Tests: `node --test` (`tests/*.test.mjs`) y Playwright E2E (`tests/e2e/*.spec.js`, `npm run test:e2e`).

## Estructura

```text
paginas/*.html           Páginas de la tienda (inicio, catalogo, producto, mayoristas, pedido, privacidad, 404)
parciales/*.html         Cabeza (meta, CSS, importmap de GSAP), cabecera, pie y globales (búsqueda, aviso, edad);
                         el build los inserta donde la página dice <!-- @parcial nombre -->
admin.html               Panel privado (la seguridad está en el servidor, no en el HTML)
css/base.css, componentes.css, navegacion.css   Tokens, componentes (matriz §8) y View Transitions
css/paginas/*.css        Estilos por página (cabecera-carrito, inicio, catalogo, producto)
css/paginas/globales.css Pie del sitio (.pie-sitio), búsqueda y verificación de edad (css/tienda.css de la V30 se retiró en el cierre)
css/admin.css            Estilos del panel
js/comun/formato.js      Helpers compartidos sin DOM (tienda, panel y tests): nombreProducto, puffsCorto/puffsTexto,
                         normalizarCelular, fechaHoraColombia
js/motion.js             Única puerta a GSAP (DESIGN.md §6.8); tolera que GSAP no cargue
js/tienda/               Módulos de la tienda (cada página importa solo lo suyo)
  main.js                Arranque común (iniciarTienda con ganchos por página): cabecera, panel, edad, búsqueda
  paginas/<pagina>.js    Entrada de cada página (producto.js resuelve /producto/<slug> o el id viejo)
  panel-carrito.js       Cabecera, panel/hoja del carrito y agregarConVuelo
  movimiento.js          Carga diferida de motion.js con respaldo sin animación a 400 ms
  tarjeta.js, filtros.js Tarjeta compartida del catálogo y filtros puros
  inicio-hero.js, marcas.js, compra5.js, publico.js, transicion-foto.js  Piezas por página
  hero-referencias.js    Lista de referencias del hero (se cambia solo aquí); hero-rotacion.js, compra5-inicio.js, inicio-diferido.js cargan tras `load`
  disponibilidad.js      Regla única de stock público para inicio, catálogo y producto
  redireccion.js         Script clásico del inicio: enlaces viejos /#producto-x, /#carrito… → rutas nuevas
  catalogo.js            Carga y normaliza el catálogo desde site-config (sin DOM)
  reparto.js             Reparto del surtido de Compra 5+ entre sabores (sin DOM)
  carrito.js             Estado del carrito, persistencia y reglas (Compra 5+, límites, stock público, agregarItem)
  pedido.js              Checkout de un paso, POST /orders, pantalla de pedido creado
  whatsapp.js            mensajePedido y waLink (único lugar donde se arman mensajes wa.me)
  ui.js                  Utilidades DOM, formato COP, búsqueda, verificación de edad
js/admin/                Panel en módulos (ADR-026): app (entrada y pestañas por rol), api, dom (h() con
                         textContent), logica (pura: CSV seguro, filtros, botones, compresión, formularios),
                         imagen (WebP ≤ 400 KB), configuracion (indicador y Resumen), vistas/*.js (una por pestaña)
assets/catalogo/         Fotos del catálogo normal (WebP; los JPG se conservan hasta confirmar la migración)
assets/compras5/         Fotos de Compra 5+
assets/marca/logo.webp   Logo
netlify/functions/       auth, orders (público), ops (panel), media, site-config, catalog-defaults,
                         expirar-pedidos (Scheduled Function cada 15 min)
netlify/functions/lib/   Lógica del servidor con store inyectable: blobs (ETag + escritura condicional),
                         inventario (stock + reservas + carga masiva), pedidos, expiracion, ajustes, auditoria,
                         migracion (V25 → v31), catalogo, estado-config, celular, contexto, plantillas
                         (mensajes del panel), csv, reportes
tests/                   node:test (humo, funciones, formato, pedidos, ops, panel); E2E Playwright en tests/e2e
playwright.config.js     E2E: webServer netlify dev :8888, proyectos escritorio y movil-375
scripts/configurar-produccion.sh  Variables de producción en Netlify; secretos sin eco, nunca en el repo (ADR-038)
scripts/exportar-blobs.mjs, importar-blobs.mjs  Mudanza de los almacenes del negocio entre sitios (docs/MUDANZA.md);
                         prueba por defecto, sin sobrescribir, nunca importan en producción
scripts/semilla.mjs      npm run semilla: 20 unidades por sabor en los Blobs LOCALES (se niega fuera de localhost)
scripts/build.mjs        Build: ensambla paginas/ + parciales/ en dist/<ruta>/index.html, escribe _redirects y copia SOLO
                         los archivos públicos (lo que Netlify publica, ADR-028); --vigilar reconstruye al cambiar archivos
docs/DECISIONES.md       ADRs (leer antes de cambiar arquitectura)
docs/SPEC-FASE-1.md      Spec de la Fase 1 (§10 y §11 prevalecen)
docs/ESTADO-PROYECTO.md  Punto de partida: estado exacto, sitios, cómo probar y desplegar, prompt para retomar
docs/HANDOFF.md          Detalle técnico de la Fase 2 y notas para continuar
docs/SPEC-FASE-2.md      Tareas de la Fase 2 y contrato data-prueba (§5)
docs/gsap.md             Reglas de GSAP del proyecto (para quien anima)
docs/lecciones.md        Lecciones aprendidas (incidente de agy/orq.py)
docs/prototipos/         Prototipo B del hero (referencia visual) y su script de capturas
docs/RESUMEN-FASE-1.md   Resumen autocontenido de la Fase 1 (checkpoints, métricas, cómo probar, riesgos, audit)
docs/PENDIENTES-CLIENTE.md  Datos que debe confirmar el cliente
docs/OPERACION.md        Dejar la tienda vendiendo: variables, deploy, panel del cliente, prueba punta a punta, pendientes
docs/MUDANZA.md          Pasar repo, Netlify, Turnstile y datos a la cuenta del cliente
```

## Comandos

```bash
npm install          # dependencias
npm run dev          # build + vigilancia + netlify dev sobre dist/ (las páginas se ensamblan; no hay index.html en la raíz)
npm run lint         # ESLint
npm run format       # Prettier (escribe)
npm test             # tests
npm run test:e2e     # E2E (levanta netlify dev en :8888)
npm run semilla      # stock de prueba en los Blobs locales (con npm run dev arriba)
```

Variables de entorno: ver `.env.example`. Nunca en el código ni en git.

## Decisiones vigentes (resumen; detalle en docs/DECISIONES.md)

1. Arquitectura semi-manual: sin chatbot, sin API de WhatsApp, sin webhooks; solo enlaces `wa.me`.
2. Flujo: carrito → formulario mínimo (nombre, celular, ciudad, dirección, barrio/indicaciones opcional) → servidor valida, recalcula, reserva stock y crea `NV-AAMMDD-XXXXXX` → `wa.me` a la tienda.
3. Más decisiones de la Fase 1 (ADR-013 a 026): sin stock registrado = agotado, Turnstile obligatorio, reservas con reparación en la expiración, reintentos máx. 3, migración V25 manual con `dryRun`, helpers de formato compartidos; el servidor decide las acciones del pedido y arma los mensajes del panel, carga masiva de stock todo o nada, precios auditados por catálogo, reportes v31 con Nequi y Bre-B, `NEBLUA_PEDIDOS_POR_HORA`. Fase 1.5 (ADR-027 a 030): reportes solo para el principal, se publica solo `dist/`, consistencia fuerte en Blobs, `noindex` solo en staging.
4. Mensaje a WhatsApp: código, ítems y total. **Sin datos personales.** Formato en un solo módulo con línea fija `Pedido NV-XXXXXX`.
5. Panel: "Enviar datos de pago" (wa.me al cliente) → "Pago confirmado" → "Enviado" → "Entregado".
6. Sin subida de comprobantes ni checkout de 3 pasos en la web.
7. Estados: `pendiente_pago`, `pago_confirmado`, `enviado`, `entregado`, `cancelado`, `expirado`.
8. Stock reservado al crear el pedido; expira a las N horas (Ajustes, defecto 24) con Scheduled Function.
9. Compra 5+ usa el mismo carrito.
10. Configurable solo en Ajustes: WhatsApp, Nequi, Bre-B, titular, plantillas, horas de expiración.
11. Catálogo: una sola fuente (Blobs; defaults en `catalog-defaults.mjs`).

## Reglas de negocio (no cambiar sin confirmación del cliente)

- Dos catálogos independientes: **catálogo normal** y **Compra 5+**, con precios distintos. Nunca mezclar ni copiar precios entre ellos.
- Compra 5+: mínimo 5 unidades **de la misma referencia**, **solo surtido** (ADR-036: la tienda reparte; sabores específicos por WhatsApp); máximo 10 por sabor sumando ambas modalidades. **Pendiente de ratificar.**
- Precios, sabores, fotos y nombres: no modificarlos sin indicación expresa.
- Pago anticipado; el envío lo paga el cliente al recibir. Una captura no prueba el pago: confirmación manual.
- Roles: `principal` (todo), `respaldo` (pagos y gastos), `encargado` (solo despacho; **nunca** costos, gastos ni utilidades). Los permisos se verifican en el servidor.
- No borrar pedidos ni registros históricos: archivar.

## Reglas de diseño (Fase 2; detalle en DESIGN.md)

1. `DESIGN.md` es la fuente de verdad visual y de movimiento; `PRODUCT.md`, la del producto. Si un spec contradice `DESIGN.md`, se pregunta.
2. Colores, tipografía, espaciado, radios y sombras solo por token (`DESIGN.md` §2–§5). Ningún hex suelto fuera de `:root`. Chakra Petch solo en titulares y precios; todo lo demás en DM Sans.
3. El único color saturado de cada escena es el `--glow` del producto (§2.2); nunca en texto ni en fondos de botón.
4. Un solo momento coreografiado al entrar: la entrada del hero del inicio; después, solo la rotación de productos del hero (ADR-032). Nada aparece "deslizándose" al hacer scroll; ScrollTrigger solo en el momento del hero (§6.5).
5. Solo se animan `transform` y `opacity` (en GSAP: `x`, `y`, `scale`, `rotation`, `autoAlpha`). Hover y presión son CSS.
6. GSAP solo dentro de `js/motion.js`, importado por el importmap desde `js/vendor/` (versión fija, `js/vendor/VENDOR.md`); las demás tareas llaman sus helpers (`js/tienda/movimiento.js` fuera del inicio). Quien anima carga `docs/gsap.md`.
7. Todo efecto vive en `gsap.matchMedia()` con versión reducida; `prefers-reduced-motion` deja el contenido visible y quieto.
8. Presupuesto por página de la tienda: JS inicial ≤ 60 KB gzip (todo lo que se descarga antes de `load`, GSAP incluido; `motion.js` diferido fuera del inicio, DESIGN.md §6.6); solo el inicio puede llegar a 65 KB con condiciones. LCP < 2,5 s en gama media, Lighthouse móvil rendimiento ≥ 90. El panel no carga GSAP.
9. Todo control tiene los estados de la matriz §8: default, hover, focus-visible, active, disabled y cargando. Foco común con `--hielo`; nunca `outline: none` sin reemplazo.
10. Áreas táctiles ≥ 44 px; texto ≥ 12 px (12 px solo en el contador del carrito); campos de 16 px.
11. Alertas, toasts, modales, errores y la verificación de edad usan los componentes de §9. Prohibidos `alert()`, `confirm()` y `prompt()`.
12. Sin clichés: eyebrows o etiquetas en mayúsculas sobre títulos, numeraciones 01/02/03 en contenido no secuencial, palabra del titular en otro color, flechas en botones, glifos Unicode o emoji como íconos (§10), glassmorphism, `backdrop-filter`, blobs redondos. Sin motivos gamer (HUD, glitch, scanlines, pixel art, fuentes LCD).
13. Vender sin mentir: precio, stock y "Quedan N" vienen del servidor; sin reseñas, contadores ni urgencia inventada.
14. Nada que apele a menores (caricaturas propias, colores infantiles, lenguaje juvenil) ni motivos gráficos copiados de las marcas vendidas.
15. Cada tarea visual se acepta con capturas a 1440 y 375 px (y una con movimiento reducido si anima) comparadas con `DESIGN.md` §12 y el prototipo B (`docs/prototipos/hero-b.html`).

## Modo de trabajo (permanente)

- **Inicio (desde 2026-11-08): flujo manual `orquestador-agy` v1.** Claude planea, escribe un solo prompt y revisa el diff; Heiner lo lanza en agy (Argon) e implementa por secciones, con reportes en `.orquesta/inicio/` (ignorado por git). En la sesión de agy no existen `node` ni `npm`, y sus reglas niegan `git` y `rm`: los obreros verifican con `grep`, `cat`, `wc`, `head` y `tail`, y Claude corre lint, tests, build y E2E en la revisión. `orq.py` sigue retirado (`docs/lecciones.md`). Lo que no se haga con agy sigue el modo director + subagentes de abajo.
- **Cierre de la Fase 2 (desde 2026-11-10): mismo flujo manual**, por lotes, en `.orquesta/fase2-cierre/` (ignorado por git). Los commits los hace Heiner, uno por sección; Claude entrega el comando tras revisar el diff.
- **Director + subagentes Claude.** El asistente principal es director y QA: implementan subagentes con un brief sacado de `docs/SPEC-FASE-2.md`; él solo implementa correcciones pequeñas. **Modelo por riesgo:** Sonnet para 002, 006, 010 y 011; Opus para 003, 004, 005, 007, 008 y 009.
- **Brief de cada subagente:** objetivo y criterios de aceptación verificables; lista explícita de archivos que puede tocar (ningún otro); contexto mínimo (secciones del spec y de `DESIGN.md`, ADRs, rutas clave); skills que debe usar (los que animan cargan `docs/gsap.md` y usan solo los helpers de `js/motion.js`); prohibiciones (git, dependencias, tests existentes, textos comerciales); qué devolver (archivos, qué hizo, qué verificó, qué no pudo verificar).
- **Archivos dueños por agente:** dos subagentes nunca tocan el mismo archivo a la vez. Solo van en paralelo tareas con archivos disjuntos; si comparten archivos, en secuencia. **Máximo 2 subagentes en paralelo.**
- **Tests existentes:** solo los toca el director, y solo cuando el marcado lo exige, respetando el contrato `data-prueba` (`docs/SPEC-FASE-2.md` §5).
- **Revisión obligatoria** de cada entrega por el director con la skill `agent-skills:code-review-and-quality`: leer el diff completo, verificar los criterios y, para lógica crítica, una mutación rápida para comprobar que los tests la detectan. Si no pasa, se devuelve al **mismo** subagente con feedback concreto. **Máximo 2 rondas**; si sigue fallando, la corrige el director y lo anota. La TASK-009 y cualquier tarea que toque el flujo de pedido las revisa además un subagente revisor nuevo, sin contexto y en solo lectura, con el spec y el diff.
- **QA por tarea:** `npm run lint`, `npm test` y `npm run format:check` en verde; capturas a 1440 y 375 px, también con `prefers-reduced-motion`, comparadas con `DESIGN.md` y el prototipo B; solo `transform` y `opacity` animados; JS inicial medido contra el presupuesto; si toca flujos (carrito, pedido, rutas), E2E completos en la rama del usuario.
- **El navegador integrado es compartido:** si un subagente lo usa, el director no hace capturas al mismo tiempo (o usa otra pestaña y lo verifica).
- **Skills:** agent-skills (`code-review-and-quality`, `test-driven-development`, `incremental-implementation`, `frontend-ui-engineering`, `security-and-hardening`); `docs/gsap.md` para quien anima (las gsap-skills, `emil-design-eng` y `design-taste-frontend` están instaladas en local e ignoradas por git; taste-skill es solo criterio estético: si choca con `DESIGN.md`, manda `DESIGN.md`, y no se ejecutan su flujo ni sus scripts); **Impeccable** solo para el director (no actualizar Impeccable durante la fase); documentación oficial (Context7, docs.netlify.com, playwright.dev) antes de usar APIs de Netlify o Playwright; principio **Ponytail** (reutilizar lo existente, sin frameworks ni dependencias nuevas sin aprobación).
- **Git:** obreros y subagentes, solo lectura. El director puede hacer `add`, `commit`, `push`, `pull` y `fetch` en `dev` (autorizado por el dueño el 2026-11-08). **A `main` no se sube nada sin orden expresa del dueño:** cada push a `main` despliega. Un commit convencional por tarea, con cuerpo que lista los cambios.
- **Despliegues:** `neblua-staging` solo con el comando del README (`--site`); `aesthetic-muffin-79a834` se despliega solo con cada push a `main` (ver `docs/ESTADO-PROYECTO.md`). Nunca tocar el sitio del cliente (`verdant-kelpie-68b274`).
- **Reporte al cerrar cada tarea (corto):** qué se hizo, qué se verificó, qué no se pudo probar y el comando de commit.

## Reglas de trabajo

- **Git:** ver "Modo de trabajo". Commits convencionales (`feat:`, `fix:`, `refactor:`, `chore:`, `docs:`, `test:`) en `dev`.
- Antes de programar una fase: spec + plan, y esperar aprobación.
- Después de cada tarea: `npm run lint` y `npm test`, y reportar qué se verificó.
- No agregar frameworks ni dependencias sin preguntar. Reutilizar lo existente.
- No cambiar diseño visual ni textos comerciales sin avisar (el rediseño es la Fase 2).
- Si algo es ambiguo, preguntar una sola cosa concreta en vez de asumir.
- Consultar la documentación actual (Context7 o la oficial) de Netlify Functions, Netlify Blobs y Playwright antes de usar sus APIs.
- **Nunca** escribir llaves, contraseñas, tokens ni números reales (teléfono, Nequi, Bre-B) en código, docs o commits.
- **Datos de producción:** no reinicializar ni sobrescribir los almacenes Blobs existentes (`neblua-orders-v25`, `neblua-site-config-v23`, `neblua-order-proofs-v25`, `neblua-product-images-v30`, `neblua-finance-v30`) sin respaldo y autorización. Toda migración debe ser aditiva y reversible. Almacenes nuevos de la Fase 1: `neblua-pedidos-v31`, `neblua-inventario-v31`, `neblua-ajustes-v31`, `neblua-auditoria-v31`.
- **Escrituras en Blobs:** siempre con `lib/blobs.mjs` (`leerConEtag` / `actualizar`): escritura condicional, máximo 3 intentos con espera, y ETag por `list()` solo si la lectura no lo trae (BlobsServer local).
- No confiar en precios, stock ni estados enviados desde el navegador.
- Una prueba local no es una prueba en Netlify publicado.
- Los almacenes Blobs son de todo el sitio: nunca probar con un deploy preview del sitio de producción; usar un sitio Netlify de pruebas aparte.

## Convenciones de código

- Todo en español (Colombia): nombres de funciones y variables, comentarios, textos de interfaz y mensajes de error.
- Prettier: comillas simples, ancho 120. ESLint flat config sin avisos. Sin typecheck (JavaScript sin TypeScript).
- Lógica nueva: función pura en `netlify/functions/lib/` (servidor), `js/admin/logica.js` (panel) o un módulo sin DOM de la tienda, con tests `node:test` que la cubran.
- En el panel, los datos del servidor se pintan solo con `textContent` (helper `h` de `js/admin/dom.js`); en la tienda, con `createElement`/`textContent`. Nunca `innerHTML` con datos.
- `js/tienda/whatsapp.js` es el único lugar que arma mensajes `wa.me`.
- Placeholders en código, tests y docs: `3000000000` (nunca números reales).

## Cumplimiento

- Producto con nicotina, solo para mayores de 18 años. La casilla de edad no reemplaza la verificación real antes de entregar.
- Minimizar datos personales (Ley 1581 de 2012). No publicar direcciones ni documentos de compradores.
- Revisión legal pendiente de la normativa sobre vapeadores antes de abrir ventas.
