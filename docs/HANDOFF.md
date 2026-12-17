# HANDOFF — Fase 2 (rediseño de la tienda) en curso

> **Punto de partida para una sesión nueva: `docs/ESTADO-PROYECTO.md`.** Este archivo guarda el detalle técnico.

**Nota del 2026-11-10:** §1 y §2 son históricos. El modo de trabajo y el estado vigentes están en `docs/ESTADO-PROYECTO.md` y `CLAUDE.md`; el presupuesto del inicio ya está resuelto.

Documento para que una sesión nueva continúe sin perder contexto. Fecha: 2026-10-30. Rama: `dev`.

**Lee primero:** `docs/SPEC-FASE-2.md` (tareas, criterios y §5 contrato `data-prueba`), `DESIGN.md` (fuente de verdad visual y de movimiento), `PRODUCT.md`, `CLAUDE.md` (reglas de diseño y modo de trabajo) y `docs/DECISIONES.md`. La Fase 1 está resumida en `docs/RESUMEN-FASE-1.md` y en la §6 de este archivo.

## 1. Modo de trabajo de la Fase 2: solo Claude

Desde la TASK-002 la fase se termina **solo con Claude**: sin agy (Antigravity CLI) ni `orq.py` para despachar obreros. El orquestador (`.orquesta/`, la skill y `~/.gemini`) se deja como está, sin tocarlo ni arreglarlo.

**Por qué:**

- **agy headless no sirvió.** Un comando denegado por sus reglas aborta toda la sesión en vez de devolver un error al modelo. Las reglas se pusieron primero en el archivo equivocado (la config del IDE, `~/.gemini/config/config.json`, ya restaurada desde su respaldo); el CLI del snap lee `~/snap/antigravity-cli/common/.gemini/antigravity-cli/settings.json`. Las reglas se comparan por prefijo (`npx prettier --check --write` pasaba). En su sandbox no existen `node` ni `npx`, así que el obrero no puede correr lint ni tests. La prueba de humo siguió fallando.
- **Bug de `orq.py`:** cuando el revisor devuelve una respuesta vacía, guarda el esquema JSON como veredicto (el respaldo `extraer_json(out, "veredicto")` lee la salida cruda, que incluye `json_schema`). No se arregla en esta fase; está anotado en `docs/lecciones.md`.
- La TASK-001 se hizo con `orq.py` en nivel director, revisada por un subagente Claude sin contexto y aplicada con `--sin-revision` por decisión del usuario.

**Cómo se trabaja ahora:**

- El asistente principal es **director y QA**. Implementan subagentes Claude con un brief sacado de `docs/SPEC-FASE-2.md`: objetivo, criterios, archivos permitidos, skills y qué devolver.
- **Modelo por riesgo:** Sonnet para 006, 010 y 011 (la 002 también fue Sonnet); Opus para 004, 005, 007, 008 y 009 (la 003 también fue Opus).
- Los subagentes que animan cargan `docs/gsap.md` y usan solo los helpers de `js/motion.js`. Impeccable es solo para el director.
- **Paralelo máximo 2**, con archivos disjuntos.
- **Revisión del director** con `agent-skills:code-review-and-quality`, máximo 2 rondas devolviendo al mismo subagente (con `SendMessage`); si sigue fallando, la corrige el director y lo anota. La 009 y cualquier tarea que toque el flujo de pedido las revisa además un subagente revisor nuevo, sin contexto y en solo lectura, con el spec y el diff.
- Solo el director toca tests existentes, y solo cuando el marcado lo exige, respetando el contrato `data-prueba`.
- **QA obligatoria por tarea:**
  - `npm run lint`, `npm test` y `npm run format:check` en verde;
  - capturas a 1440 y 375 px, también con `prefers-reduced-motion`, comparadas con `DESIGN.md` y el prototipo B (`docs/prototipos/hero-b.html`);
  - solo `transform` y `opacity` animados;
  - peso del JS inicial medido contra el presupuesto (≤ 60 KB gzip por página);
  - si toca flujos (carrito, pedido, rutas), E2E completos (`npm run test:e2e`) en la rama del usuario.
- **Git:** solo lectura para todos. Un commit por tarea: el director entrega el comando y espera a que el usuario lo ejecute antes de seguir con la siguiente que dependa de ella.
- **No desplegar a staging hasta el cierre de la fase.**

## 2. Estado de las tareas

| Tarea    | Qué                                                             | Modelo              | Estado                                                                           | Commit    |
| -------- | --------------------------------------------------------------- | ------------------- | -------------------------------------------------------------------------------- | --------- |
| Etapa A  | Dirección de diseño, GSAP autoalojado, prototipos del hero      | director            | commiteada                                                                       | `9b5432e` |
| TASK-001 | Estructura multipágina, rutas, build de parciales, E2E migrados | director (`orq.py`) | commiteada                                                                       | `63beae7` |
| TASK-002 | Tokens, fuentes autoalojadas y CSS base                         | Sonnet              | commiteada                                                                       | `43b62d1` |
| TASK-003 | Componentes, `js/motion.js` y mapa visual de productos          | Opus                | commiteada (2 rondas: el vuelo usaba `Flip.fit` y animaba `top`/`left`/`margin`) | `264f4a4` |
| Extra    | `motion.js` tolerante a fallos de GSAP (`import()` protegido)   | Opus                | commiteada (1 ronda)                                                             | `819de68` |
| TASK-004 | Cabecera, panel/hoja del carrito y vuelo al carrito             | Opus                | commiteada (2 rondas: el panel dependía de que cargara motion.js)                | `63dc9eb` |
| Extra    | `npm run semilla` (stock de prueba solo en Blobs locales)       | Sonnet              | commiteada con la 004                                                            | `63dc9eb` |
| Extra    | Recorte: entrada por página y JS viejo fuera                    | Opus                | commiteado (revisor sin contexto: aprobado)                                      | `512c6e9` |
| TASK-005 | Inicio con hero coreografiado y neblina                         | Opus                | hecha **con presupuesto pendiente** (~68 KB gzip > 65; `npm test` en rojo)       | `896a13d` |
| TASK-006 | Catálogo con filtros animados con Flip                          | Sonnet              | commiteada (1 ronda); tarjeta compartida `js/tienda/tarjeta.js`                  | `3539b36` |
| TASK-007 | Página de producto                                              | Opus                | commiteada (1 ronda; el director repuso un texto legal)                          | `576be9b` |
| TASK-008 | Mayoristas (Compra 5+) con barra de progreso                    | Opus                | pendiente                                                                        | —         |
| TASK-009 | Pedido y confirmación (riesgo alto, revisor adicional)          | Opus                | pendiente                                                                        | —         |
| TASK-010 | Privacidad y 404                                                | Sonnet              | pendiente                                                                        | —         |
| TASK-011 | Panel: 4 hallazgos del audit (sin GSAP)                         | Sonnet              | pendiente                                                                        | —         |

**Dependencias:** 004 → (005, 006, 007) → (008, 009, 010). La 011 puede ir en cualquier momento (ya pasó la 002). Con paralelo máximo 2.

**Pendientes de la TASK-005 (decisión del dueño):**

- Presupuesto del inicio: ~68 KB gzip antes de `load` (30,5 KB del grafo + `motion.js` y GSAP pedidos con `import()` al evaluar). Tope: 65 KB. Opciones: recortar lo que no se ve al cargar (selector de sabor, destacados, abanico) con `import()` diferido, o cargar `motion.js` tras `load`.
- En 4G lento GSAP llega a ~3,8 s: la entrada no se ve y el texto y los CTAs aparecen ~0,8 s después de la foto (respaldo CSS de 1,5 s). Opciones: bajar el respaldo a ~1 s o no ocultar el pie durante la espera.
- El `modulepreload` de `motion.js`/GSAP se probó y se descartó (empeoraba el LCP).

**Cierre de la fase (cuando estén las 11; incluye lo que el spec llama TASK-012):**

1. `/impeccable polish` y `/impeccable audit` de la tienda y del panel; corregir lo de diseño y reportar lo demás. Retirar `css/tienda.css` y el código muerto.
2. E2E completos y Lighthouse en móvil (rendimiento, accesibilidad y buenas prácticas), con peso de JS inicial y LCP.
3. Comando de deploy a staging (`neblua-staging`, con `NEBLUA_NOINDEX=true`) y lista de pruebas para iPhone en Safari, por página, incluyendo el hero con y sin "Reducir movimiento" y arrastrar con el dedo la hoja del carrito hacia abajo para cerrarla (y soltarla antes del 30 %: debe volver a su sitio).
4. `docs/RESUMEN-FASE-2.md` autocontenido para otra IA: qué se hizo por tarea, qué modelo, revisiones y rechazos, decisiones nuevas, métricas antes y después, lo no verificado, el incidente de agy y `orq.py`, y las skills usadas (cuáles sirvieron). Mostrarlo completo.

## 3. Estado intermedio (esperado, no es un bug)

- `css/tienda.css` sigue dando estilo a las páginas mientras cada tarea las rehace. Al quitar Barlow Condensed en la TASK-002, sus títulos cayeron a una sans de respaldo.
- **No desplegar a staging hasta el cierre de la fase.**

## 4. Decisiones del dueño (2026-10-30)

Fuente B (Chakra Petch solo en titulares, precios y wordmark + DM Sans), sin motivos gamer; wordmark tipográfico provisional; textos nuevos (párrafo del hero, Cómo comprar, 404) como borrador a validar en staging; destacados = orden del catálogo, solo con stock; sin WhatsApp flotante (ícono en la cabecera, el pie y la confirmación); sin la nota "desde Medellín"; "Continuar al pago" → "Hacer pedido"; privacidad sin comprobantes; no actualizar Impeccable durante la fase. Slug desde el nombre visible y `/#compra5-x` → `/mayoristas#compra5-x`. Pendientes del cliente en `docs/PENDIENTES-CLIENTE.md` (ítems 26–28 nuevos).

## 5. Notas técnicas de la Fase 2

- **Build multipágina sin framework:** `paginas/*.html` + `parciales/*.html` (marcador `<!-- @parcial nombre -->`), ensamblados por `scripts/build.mjs` en `dist/<ruta>/index.html`. `_redirects` con `/producto/*  /producto/index.html  200`. `netlify dev` sirve `dist/` (`[dev] publish = "dist"`). El build no publica `.md`. Cada página tiene su entrada en `js/tienda/paginas/*.js`, que llama `iniciarTienda()` de `js/tienda/main.js`.
- **Enlaces viejos con `#`:** el fragmento no llega al servidor, así que los redirige el cliente (`js/tienda/redireccion.js`): `/#producto-<id>` → `/producto/<slug>`, `/#compra5-<id>` → `/mayoristas#compra5-<id>`, más `#carrito`, `#checkout`, `#catalogo` y `#promociones`. El slug sale de `slugProducto()` en `js/comun/formato.js`.
- **Edad:** `localStorage` `neblua_edad_v1` (30 días, respaldo en `sessionStorage`).
- **GSAP 3.15.0 autoalojado** en `js/vendor/` (versión fija en `js/vendor/VENDOR.md`). Importar el UMD como módulo falla ("Cannot set property window"), así que los puentes `js/vendor/gsap*.js` lo cargan como script clásico (`cargar-script.js` + top-level await). Importmap con `gsap`, `gsap/SplitText`, `gsap/Flip` y `gsap/ScrollTrigger`. Pesos gzip: gsap 28,4 KB, SplitText 3,6 KB, Flip 9,7 KB, ScrollTrigger 18,0 KB.
- **`js/motion.js` es la única puerta a GSAP** (un test falla si otro archivo lo importa). API: `reducido`, `entradaHero`, `neblina`, `volarAlCarrito`, `reordenarConFlip`, `abrirPanel`, `cerrarPanel`, `toast`, `abrirModal`, `cerrarModal`, `progreso`, `cruzar`, `momentoScroll`, más `CURVA` y `DURACION` (en `js/motion-valores.js`, sin imports). SplitText, Flip y ScrollTrigger se cargan con `import()` diferido. `volarAlCarrito` no usa Flip (clon fijo, solo `x`/`y`/`scale`/`autoAlpha`). Contrato del panel: `[data-panel-caja]` y `[data-panel-fondo]`, escritorio `(min-width: 768px)`. Toast en `.toasts` (`role="status"`). Modal sobre `<dialog>`; `data-obligatorio` impide cerrarlo con Esc. Limitación aceptada: si no carga `js/vendor/`, toasts y modal no funcionan.
- **Componentes:** `css/componentes.css` (matriz de estados de `DESIGN.md` §8), `js/tienda/iconos.js` (`icono(nombre, {etiqueta})`, SVG propios), `js/tienda/productos-visual.js` (`visualProducto(p)` → `{foto, glow}`).
- **`/_muestras/` solo en desarrollo:** las páginas de `paginas/` que empiezan con `_` (p. ej. `_componentes.html`) se publican en `dist/_muestras/` solo con `npm run dev` (`construir(..., { muestras: true })`); producción y los E2E nunca las publican (`tests/muestras.test.mjs`).
- **Contrato `data-prueba` de los E2E** (`docs/SPEC-FASE-2.md` §5): los E2E ubican elementos por `data-prueba`, con el helper `prueba(page, nombre)` y la lista `PAGINAS` de `tests/e2e/ayudantes.js`. Ninguna tarea quita esos atributos al rehacer el marcado.
- **Presupuesto:** `tests/presupuesto.test.mjs` mide el JS inicial gzip de cada página (≤ 60 KB).
- **QA visual:** un script de Playwright que captura las 7 rutas a 1440 y 375 px, con y sin movimiento reducido, y reporta errores de consola y scroll horizontal (aceptando la edad por `localStorage`). Capturas del prototipo: `docs/prototipos/capturar.mjs` con `python3 -m http.server 8790`.
- **Puerto 8888:** si queda ocupado, matar el pid del `netlify dev` (un `pkill -f` desde la misma shell puede matarse a sí mismo y devolver 144).
- **Carga diferida de `js/motion.js` (TASK-004, provisional, la decide el dueño):** las páginas no importan `motion.js` de forma estática; `panel-carrito.js` lo pide con `import()` en reposo tras `load` o en la primera interacción, y si no llega en 400 ms usa un respaldo local sin animación (`movimiento()`). JS inicial por página: ~27 KB gzip. Con import estático, GSAP + `motion.js` (~36,8 KB) la pasaban a ~63 KB. **Decisión del dueño (2026-10-30):** se mantienen 60 KB; antes de la 005 cada página carga solo su JS y se recorta el JS viejo; el inicio puede llegar a 65 KB solo si no cabe y con LCP independiente de GSAP (DESIGN.md §6.6, `EXCEPCIONES` en `tests/presupuesto.test.mjs`).
- **Carrito:** panel/hoja en `parciales/carrito.html` + `js/tienda/panel-carrito.js` (evento `carrito:cambio` de `carrito.js`). Los `data-prueba` del carrito viven en el panel; `/pedido` conserva su resumen viejo con su botón "Hacer pedido" hasta la TASK-009. Pruebas manuales: `npm run dev` y `npm run semilla` (20 unidades por sabor, solo servidor local).
- **Métricas al cierre de la TASK-003:** 318 tests `node:test`; E2E 23 pasan y 5 omitidos; lint y format en verde.

## 6. Fase 1 y 1.5 (cerradas)

| Checkpoint                                                    | Commit                    |
| ------------------------------------------------------------- | ------------------------- |
| Fase 0 — base profesional                                     | `39b4986`                 |
| 1A — rendimiento, catálogo unificado, bugs, seguridad         | `ad1e897`                 |
| 1B — flujo de pedido, reserva/expiración, inventario separado | `c19c149`                 |
| 1C — panel usable en celular + E2E Playwright                 | `62b99fc`                 |
| 1.5 — staging `neblua-staging` (sitio Netlify independiente)  | commiteada por el usuario |

Staging: https://neblua-staging.netlify.app (Site ID `f7cb49dd-cfe5-4b69-9a64-498cd92d6992`), en la cuenta personal del desarrollador; el repo no está vinculado, todo comando lleva `--site` (para logs, `NETLIFY_SITE_ID=<id> npx netlify logs ...`). Visitor access desactivado durante las pruebas. Cómo desplegar: README → "Deploy: staging y producción por separado". Lo verificado en staging y lo que no (Turnstile con token falso, Safari/iPhone) está en `docs/RESUMEN-FASE-1.md` §8.

**Pendiente fuera de la Fase 2:** pruebas manuales del iPhone en staging, pendientes del cliente (`docs/PENDIENTES-CLIENTE.md`, empezando por el **urgente**: producción publica todo el repo) y el lanzamiento de la v31 con el checklist del README.

## 7. Notas técnicas de la Fase 1 (vigentes)

**Correr en local**

```bash
npm install
```

```bash
npm run dev
```

`npm run dev` = `node scripts/dev.mjs` (build a `dist/`, vigilancia y `netlify dev`; netlify-cli 27.14.2 es devDependency). Para dejarlo en segundo plano con log: `node scripts/build.mjs && npx netlify dev --offline --port 8888` (sin las muestras de `/_muestras/`). Sirve en `http://localhost:8888`, con funciones y Blobs en sandbox (`.netlify/blobs-serve`, ignorado por git). Para reiniciar los datos locales de un almacén, borrar su carpeta en `.netlify/blobs-serve/{entries,metadata}/unlinked/site:<almacén>` (solo datos locales; nunca producción).

**Tests y calidad:** `npm test` (`node --test "tests/**/*.test.mjs"`), `npm run lint`, `npm run format:check`. La lógica de servidor está en `netlify/functions/lib/` con store inyectable (`ctx`), probada con un almacén falso en memoria (`tests/pedidos.test.mjs`).

**Variables de entorno** (ver `.env.example`; en producción, en Netlify): `NEBLUA_ADMIN_PASSWORD` (≥14), `NEBLUA_SESSION_SECRET` (≥32), opcionales `NEBLUA_BACKUP_PASSWORD`, `NEBLUA_STAFF_PASSWORD`, `NEBLUA_USERS_JSON`; **obligatorias en producción** `NEBLUA_TURNSTILE_SITE_KEY` y `NEBLUA_TURNSTILE_SECRET`; `NEBLUA_WHATSAPP_DEFAULT` (mientras no haya número en Ajustes). Existe un `.env` local (ignorado por git) con contraseñas de prueba **aleatorias**; para scripts: `set -a; . ./.env; set +a`. No imprimir sus valores. El clasificador de permisos puede bloquear a un subagente la lectura de `.env`: en ese caso el orquestador hace el login o se usa un mock.

**Llamadas al servidor en local:** todos los POST llevan `Origin: http://localhost:8888`. Login: `POST /.netlify/functions/auth?action=login` `{username, password}` → cookie `neblua_session_v30` (formato `usuario.rol.expira.firma`). Panel: `/.netlify/functions/ops` (vistas `dashboard`, `orders`, `order` con `acciones` y `mensajes`, `inventory`, `settings`, `configStatus`, `catalog`, `expenses`, `reports` v31, `audit`, `proof`; acciones `transition`, `cancel`, `stock`, `stockBulk`, `price`, `settings`, `migrateV25`, `expireNow`, `catalogSave`, `uploadPhoto`, `expense`). Contrato en `docs/SPEC-FASE-1.md` §12. Público: `orders?view=public`, `POST orders {action:'create'}`, `site-config`. Contratos exactos en `docs/SPEC-FASE-1.md` §4/§10/§11 y en el código.

**Helper de ETag (`lib/blobs.mjs`):** `leerConEtag` usa el ETag de `getWithMetadata`; si falta (BlobsServer local, también en la última versión 11.1.6), lo obtiene con `list({ prefix: key })` **antes** de releer los datos. `actualizar(store, key, fn)` hace leer-modificar-escribir condicional con máx. 3 intentos; `fn` puede devolver `{error}` (aborta) o `{sinCambios:true}` (no escribe). No escribir en Blobs sin este helper.

**Gancho `?ahora=`:** `GET /.netlify/functions/expirar-pedidos?ahora=<ISO>` solo funciona en `netlify dev` (`NETLIFY_DEV === 'true'`); en producción las Scheduled Functions no se invocan por URL y el parámetro se ignora. El panel también ejecuta la expiración al listar pedidos y con `ops action:'expireNow'` (principal).

**Turnstile en local:** sin secreto, `netlify dev` omite la verificación (`captchaMode` = `skip`); en producción sin secreto = 503.

**Límite por IP:** `NEBLUA_PEDIDOS_POR_HORA` (defecto 8; almacén `neblua-order-rate-v25`), también en local. `npm run test:e2e` arranca su propio `netlify dev` con 1000 (el puerto 8888 debe estar libre; con `reuseExistingServer` reutiliza uno ya abierto, que tendría el límite de 8).

**Navegador integrado:** es compartido entre el orquestador y los subagentes; con `scroll-behavior: smooth` y el panel oculto, `scrollIntoView` sin `behavior:'instant'` puede no moverse.
