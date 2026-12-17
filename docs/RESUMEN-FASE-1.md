# Resumen de la Fase 1 — NEBLUA TIENDA

Documento autocontenido para una persona o IA que no vio las sesiones de trabajo. Fecha de cierre: 2026-10-26. Rama: `fase-1` (repositorio privado `Heiner1905/Neblua_Vape`).

Contexto mínimo: NEBLUA TIENDA es una tienda web de catálogo de vapeadores (Guacarí, Valle del Cauca, Colombia; solo mayores de 18). El cliente arma un carrito, el servidor crea un pedido con stock reservado y la venta se cierra **a mano por WhatsApp** (pago anticipado por Nequi o Bre-B que el dueño verifica). Stack: HTML/CSS/JS vanilla con ES modules sin build, Netlify Functions (Node ESM) y Netlify Blobs. Reglas permanentes en `CLAUDE.md`; decisiones en `docs/DECISIONES.md` (ADR-001 a 030); spec en `docs/SPEC-FASE-1.md` (§10, §11 y §12 prevalecen).

---

## 1. Resumen ejecutivo

1. La tienda pasó de un HTML de 2,9 MB con catálogo duplicado a uno de 21 KB que pinta el catálogo desde una sola fuente (Blobs).
2. El flujo de compra es el "C": carrito → formulario mínimo → el servidor valida, recalcula, **reserva stock** y crea `NV-AAMMDD-XXXXXX` → `wa.me` a la tienda con un mensaje sin datos personales. Si no se paga, la reserva expira (programada cada 15 min).
3. El panel privado se rehízo en módulos, usable a 375 px. Permite manejar pedidos (enviar datos de pago, confirmar pago, enviar, entregar, cancelar y liberar stock), productos, stock (incluida carga masiva), precios auditados, Ajustes completos y reportes con Nequi y Bre-B por separado. Los permisos por rol se aplican en el servidor.
4. Calidad: ESLint 0/0, Prettier limpio, 263 tests `node:test` y 21 E2E de Playwright en verde (escritorio y 375 px).
5. **Nada está probado en Netlify publicado.** No se deben abrir ventas reales hasta configurar Turnstile, cargar stock real, completar los pendientes bloqueantes del cliente y probar el sitio publicado.

---

## 2. Por checkpoint

Modo de trabajo (de `CLAUDE.md`): un orquestador divide cada checkpoint en tareas, las delega a subagentes con archivos propios (nunca dos sobre el mismo archivo), revisa cada entrega con la skill `code-review-and-quality` (diff completo, lint, tests, `netlify dev` y una mutación rápida en la lógica crítica) y la devuelve al mismo subagente si no pasa (máximo 2 rondas). Nadie hace commits: el usuario los ejecuta.

| Checkpoint | Commit    | Subagente | Tarea                                                                                                                                                                                          | Rondas | Rechazos y motivo                                                                                                                              | Corrección del orquestador                                                                          |
| ---------- | --------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Fase 0     | `39b4986` | —         | Base profesional (ESLint, Prettier, estructura, docs)                                                                                                                                          | —      | —                                                                                                                                              | —                                                                                                   |
| 1A         | `ad1e897` | A-back    | Catálogo en servidor, seguridad (`safePhoto` estricto, cookie sin `stamp`, Turnstile falla cerrado), código muerto                                                                             | 1      | — (las mutaciones de captcha y `safePhoto` las detectaron los tests)                                                                           | —                                                                                                   |
| 1A         | `ad1e897` | A-front   | Rendimiento (HTML 2,9 MB → 25 KB, WebP), catálogo con `<template>`, bugs de agotado, toast, carrito antiguo                                                                                    | 2      | Marca duplicada en Marcas; `safePhoto` del front ≠ servidor; descripción 400 ≠ 600; toast tapado en móvil                                      | Enlace profundo `#producto-x` al cargar (`scrollIntoView({behavior:'instant'})`)                    |
| 1B         | `c19c149` | B-front   | Helpers de formato compartidos (`js/comun/formato.js`)                                                                                                                                         | 1      | —                                                                                                                                              | —                                                                                                   |
| 1B         | `c19c149` | B-front   | Flujo C en la tienda (checkout de un paso, `wa.me` mínimo)                                                                                                                                     | 1      | —                                                                                                                                              | —                                                                                                   |
| 1B         | `c19c149` | B-back    | Almacenes v31, reserva atómica, expiración que repara, migración V25 con `dryRun`, `configStatus`                                                                                              | 2      | `outOfStock` ignoraba sabores sin registro                                                                                                     | —                                                                                                   |
| 1B         | `c19c149` | B-panel   | Helpers en el panel e indicador de configuración                                                                                                                                               | 2      | Tarjetas del Resumen vacías tras cambiar `dashboard`                                                                                           | —                                                                                                   |
| 1C         | (este)    | C-back    | Servidor del panel: `acciones` y `mensajes` en `view=order`, `stockBulk`, `price`, auditoría de precios en `catalogSave`, reportes v31 Nequi/Bre-B, `NEBLUA_PEDIDOS_POR_HORA`, filtros por rol | 1      | — (4 mutaciones detectadas: costos a todos los roles, `datosPago` al encargado, `stockBulk` sin todo o nada, `pago` visible para el encargado) | `tests/humo.test.mjs`: listado recursivo de archivos (fallaba con `EISDIR` ante `js/admin/vistas/`) |
| 1C         | (este)    | C-front   | Panel rehecho en módulos y usable a 375 px (9 pestañas), sin `innerHTML` con datos, CSV protegido, compresión de fotos a WebP                                                                  | 1      | — (2 mutaciones detectadas: escape CSV y botón Cancelar sin permiso)                                                                           | —                                                                                                   |
| 1C         | (este)    | C-e2e     | Playwright: config, ayudantes, 4 specs (tienda, panel, roles, móvil)                                                                                                                           | 1      | — (mutación de `vistaPedido` del encargado detectada por `roles.spec.js`)                                                                      | —                                                                                                   |

Otras notas del orquestador:

- En 1C, C-back y C-front trabajaron **en paralelo** contra un contrato escrito antes de lanzarlos (`docs/SPEC-FASE-1.md` §12). Encajaron sin ajustes.
- C-front encontró y corrigió un **bug heredado de la V30**: al guardar Compra 5+, el panel enviaba `mode:'cards'`, que el servidor trataba como catálogo normal, así que **sobrescribía el catálogo normal** con los productos de Compra 5+.
- En 1A, el 409 local de Blobs fue un hallazgo de la revisión integral (código heredado). En 1B, B-panel se cortó una vez por el límite de uso de la API y se reanudó con su contexto.
- El navegador integrado es compartido. En 1B, un subagente cambió la pestaña del orquestador durante una captura. En 1C cada uno usó su propia pestaña y el E2E usó el Chromium de Playwright.
- Al retomar el 1C seguía corriendo un `netlify dev` de la sesión anterior. Se reutilizó para la verificación inicial y se detuvo antes del E2E para que Playwright arrancara el suyo con la variable del límite.

---

## 3. Decisiones nuevas

Todas en `docs/DECISIONES.md`.

- **ADR-013** — Un sabor sin stock registrado cuenta como agotado (una sola función, `resumenStock`).
- **ADR-014** — Inventario en un blob con `stock` + `reservas` por pedido. La expiración repara las operaciones interrumpidas y las reservas huérfanas.
- **ADR-015** — Escritura condicional con máximo 3 intentos. El ETag se toma con `list()` solo si la lectura no lo trae (BlobsServer local).
- **ADR-016** — Turnstile obligatorio. El gancho `?ahora=` solo funciona con `NETLIFY_DEV === 'true'`.
- **ADR-017** — Formulario mínimo, sin seguimiento del pedido en la web, topes `maxUnidadesPorPedido` (30) y `umbralReservas` (50).
- **ADR-018** — Migración V25 → v31 manual, solo `principal`, con `dryRun` por defecto.
- **ADR-019** — Helpers de formato compartidos (`nombreProducto`, `puffsCorto`/`puffsTexto`, `normalizarCelular`, `fechaHoraColombia`).
- **ADR-020** — Detalles operativos: hora de Colombia, sin "Cotizar" por tarjeta, sin número no hay enlaces de WhatsApp, sin fotos base64.
- **ADR-021 (1C)** — El servidor calcula `acciones` por rol y arma los mensajes `datosPago`/`despacho` con las plantillas de Ajustes; el panel solo arma el `wa.me`.
- **ADR-022 (1C)** — Carga masiva de stock todo o nada, en una sola escritura (CSV o lista, máximo 500 filas).
- **ADR-023 (1C)** — Edición rápida de precio por catálogo, con auditoría `antes → después`; `catalogSave` también audita.
- **ADR-024 (1C)** — Reportes sobre pedidos v31 con Nequi y Bre-B separados. `respaldo` los veía sin costos; **revertido en la Fase 1.5 por ADR-027** (solo principal).
- **ADR-025 (1C)** — `NEBLUA_PEDIDOS_POR_HORA` (1–1000, por defecto 8).
- **ADR-026 (1C)** — Panel en módulos sin `innerHTML` con datos del servidor; `ops` con contexto inyectable para tests.

---

## 4. Desviaciones del plan

- **Sin `indice/pendientes`** (spec §3): las reservas del blob de inventario cumplen esa función.
- **Expiración que repara** (más de lo pedido): completa las operaciones interrumpidas en vez de solo liberar.
- **409 local de Blobs**: ninguna versión de netlify-cli/`@netlify/blobs` envía ETag en GET local, así que se usó el helper con `list()`.
- `migrateV25` sin `dryRun:false` explícito corre en modo prueba.
- **1C:**
  - `respaldo` vio Reportes (sin costos) al cierre del 1C; en la Fase 1.5 se revirtió (ADR-027) y el pendiente 23 quedó como pregunta al cliente.
  - Los errores de `ops` devuelven el cuerpo completo, para que `stockBulk` entregue `errores` por fila.
  - Si el celular de un pedido no se normaliza, `mensajes` viene vacío.
  - Los pedidos migrados sin método de pago cuentan en el total, pero no en Nequi ni en Bre-B.
  - El panel filtra estado y código en el navegador (el mes lo pide al servidor).
  - Para respaldo y encargado, la pestaña Stock usa los nombres del catálogo público; los productos ocultos aparecen con su id.
  - `orders.mjs` entró en el alcance de C-back solo para el límite por IP.
  - `tests/humo.test.mjs` lo corrigió el orquestador.
- Detalle en `docs/SPEC-FASE-1.md` → "Resultado del checkpoint 1B" y §12 "Resultado del checkpoint 1C".

---

## 5. Métricas

| Métrica                         | Antes de la Fase 1                           | Después                                                                                                 |
| ------------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `index.html`                    | 2.889.384 B (3.000.088 B en la V30 original) | **21.174 B**                                                                                            |
| `admin.html`                    | 3.733 B (37.330 B en la V30 original)        | **2.280 B** (estilos y scripts externos)                                                                |
| Imágenes `data:` en HTML/CSS/JS | sí (logo y fotos en base64)                  | 0 (test de humo)                                                                                        |
| ESLint                          | 19 avisos                                    | **0 errores, 0 avisos**                                                                                 |
| Prettier                        | —                                            | limpio (`npm run format:check`)                                                                         |
| Tests `node:test`               | 9                                            | **263** (196 al cierre de 1B) en 6 archivos                                                             |
| E2E Playwright                  | 0                                            | **21 pasan, 5 omitidos a propósito** (26 en total, 2 proyectos), ~52 s; dos corridas seguidas en verde  |
| `npm audit --omit=dev`          | —                                            | 0 vulnerabilidades (`npm audit` completo: 2 "high" en `toml`, dependencia de desarrollo de netlify-cli) |
| Diff del 1C                     | —                                            | 16 archivos modificados (+1.139 / −749) más 18 archivos nuevos                                          |

Los 5 omitidos son las pruebas de servidor puro (expiración y roles por API) en el proyecto móvil, y las 2 de `movil.spec.js` en escritorio.

---

## 6. Árbol de archivos y variables de entorno

```text
index.html                 Tienda pública (solo marcado)
admin.html                 Panel privado (la seguridad está en el servidor)
css/tienda.css, css/admin.css
js/comun/formato.js        Helpers compartidos sin DOM (tienda, panel, tests)
js/tienda/                 main, catalogo, carrito, pedido, whatsapp (único armado de wa.me), ui
js/admin/
  app.js                   Punto de entrada: sesión, pestañas por rol
  api.js                   request/get/post a ops y auth
  dom.js                   h() con textContent, tabla, aviso, descargarCsv, conBoton
  logica.js                Lógica pura: CSV seguro, filtros, botones por acciones, compresión, formularios, reportes
  imagen.js                Compresión de fotos a WebP ≤ 400 KB (canvas)
  configuracion.js         Indicador de configuración y tarjetas del Resumen
  vistas/                  resumen, pedidos, productos, stock, precios, ajustes, reportes, gastos, historial
assets/catalogo/, assets/compras5/, assets/marca/logo.webp
netlify/functions/
  auth.mjs                 Login y sesión (cookie neblua_session_v30, HttpOnly, Secure, SameSite=Strict)
  orders.mjs               Público: view=public, POST create (Turnstile, límite por IP)
  ops.mjs                  Panel: vistas y acciones por rol (exporta vistaGet/accion)
  site-config.mjs, media.mjs, catalog-defaults.mjs
  expirar-pedidos.mjs      Scheduled Function cada 15 min (?ahora= solo en netlify dev)
  lib/                     blobs, contexto, pedidos, inventario, expiracion, ajustes, auditoria, catalogo,
                           estado-config, migracion, celular, plantillas, csv, reportes
tests/                     formato, funciones, humo, ops, panel, pedidos (*.test.mjs, node:test)
tests/e2e/                 ayudantes.js, tienda.spec.js, panel.spec.js, roles.spec.js, movil.spec.js
playwright.config.js       webServer netlify dev :8888, proyectos escritorio y movil-375
docs/                      DECISIONES, SPEC-FASE-1, HANDOFF, PENDIENTES-CLIENTE, RESUMEN-FASE-1, legacy/
```

Almacenes Blobs:

- **Nuevos v31:** `neblua-pedidos-v31`, `neblua-inventario-v31`, `neblua-ajustes-v31`, `neblua-auditoria-v31`.
- **Se mantienen:** `neblua-site-config-v23` (catálogos), `neblua-finance-v30` (gastos), `neblua-product-images-v30` (fotos), `neblua-order-rate-v25` (límite por IP).
- **Solo lectura:** `neblua-orders-v25`, `neblua-order-proofs-v25`.

Variables (`.env.example`; en producción, en Netlify > Environment variables; nunca en git):

| Variable                                                | Obligatoria      | Uso                                                                |
| ------------------------------------------------------- | ---------------- | ------------------------------------------------------------------ |
| `NEBLUA_ADMIN_PASSWORD`                                 | Sí               | Usuario `principal` (≥ 14)                                         |
| `NEBLUA_SESSION_SECRET`                                 | Sí               | Firma de sesiones (≥ 32 aleatorios)                                |
| `NEBLUA_BACKUP_PASSWORD`                                | No               | Usuario `respaldo`                                                 |
| `NEBLUA_STAFF_PASSWORD`                                 | No               | Usuario `encargado`                                                |
| `NEBLUA_USERS_JSON`                                     | No               | Usuarios adicionales                                               |
| `NEBLUA_TURNSTILE_SITE_KEY` / `NEBLUA_TURNSTILE_SECRET` | Sí en producción | Sin el secreto no se aceptan pedidos (503), salvo en `netlify dev` |
| `NEBLUA_WHATSAPP_DEFAULT`                               | No               | WhatsApp mientras no haya uno en Ajustes                           |
| `NEBLUA_PEDIDOS_POR_HORA`                               | No               | Pedidos por IP y hora (1–1000, por defecto 8)                      |

---

## 7. Cómo probar todo, paso a paso

### En el computador

```bash
npm install
```

```bash
cp .env.example .env
```

Rellena `.env` con contraseñas y secreto **de prueba**. Luego:

```bash
npm run lint
```

```bash
npm test
```

```bash
npx playwright install chromium
```

```bash
npm run test:e2e
```

`test:e2e` arranca su propio `netlify dev` en el puerto 8888, que debe estar libre. Para probar a mano:

```bash
npm run dev
```

**Tienda** (`http://localhost:8888`):

1. Acepta la verificación de edad.
2. Agrega 1 unidad del catálogo normal y 5 de una referencia de Compra 5+.
3. Abre el carrito, completa el formulario (celular `300 123 4567`) y marca las casillas.
4. Registra el pedido y anota el código `NV-…`. El botón de WhatsApp abre un `wa.me` con solo el código, los ítems y el total.

Si todo sale "Agotado", carga stock primero en el panel (ADR-013).

**Panel** (`http://localhost:8888/admin.html`, usuario `principal`):

1. **Pedidos:** busca el código y ábrelo con **Ver detalle**.
2. **Enviar datos de pago** abre `wa.me/57<celular>` con la plantilla rellenada.
3. **Confirmar pago** (elige Nequi o Bre-B), luego **Marcar enviado** (transportadora y guía), **Avisar despacho** y **Marcar entregado**.
4. Crea otro pedido y usa **Cancelar y liberar stock**. El stock vuelve.
5. **Stock:** prueba +1 / −1 y **Fijar**. En carga masiva, pega `id,sabor,cantidad`. Con una fila inválida no se aplica nada y el error indica la fila.
6. **Precios:** cambia un precio y compruébalo en **Historial** (`precio: normal/<id> $antes → $después`). Déjalo como estaba.
7. **Productos:** crea, edita, oculta, marca agotado, sube o baja, y sube una foto grande (se comprime a WebP ≤ 400 KB).
8. **Ajustes:** WhatsApp, Nequi y Bre-B (llave y titular), plantillas, horas de expiración, tope y umbral. **Migración V25:** primero "Probar (dryRun)".
9. **Reportes:** ventas Nequi y Bre-B por separado; exporta el CSV.
10. **Expiración forzada:** `http://localhost:8888/.netlify/functions/expirar-pedidos?ahora=2099-01-01T00:00:00Z` (solo `netlify dev`). Ojo: vence **todos** los pendientes locales.
11. **Roles:** entra como `encargado`. Solo ve Resumen, Pedidos (pagados, enviados y entregados) y Stock, sin totales ni datos de pago. Como `respaldo` ve además Gastos (no Reportes, ADR-027).

### Desde el celular

Abrir `http://<IP del computador>:8888/admin.html` **no sirve para el panel**. La cookie de sesión es `Secure`, el navegador del celular no la guarda en `http://` salvo en `localhost`, y así debe seguir. Hay dos formas válidas:

**A. Android por USB (local, recomendado para probar ya).**

1. En el celular, activa _Opciones de desarrollador → Depuración USB_ y conéctalo al computador.
2. En el Chrome del computador, abre `chrome://inspect/#devices` → **Port forwarding** → regla `8888` → `localhost:8888` → activa _Enable port forwarding_.
3. Con `npm run dev` corriendo, abre en el Chrome del celular `http://localhost:8888/admin.html`. En el celular, `localhost` cuenta como origen seguro y la sesión funciona.
4. Entra como `principal` y recorre la lista anterior. Prueba sobre todo: que no haya scroll horizontal, abrir un pedido, el botón **Enviar datos de pago** (debe abrir WhatsApp con el mensaje; **no lo envíes**, el número es de prueba), confirmar pago, la pestaña Stock con +1/−1 y subir una foto desde la cámara en Productos.
5. Repite con `encargado` y `respaldo`.

**B. Sitio Netlify de pruebas (lo más parecido a producción).** Crea un **sitio Netlify aparte** (por ejemplo `neblua-pruebas`) conectado a la rama `fase-1`.

- **No uses un deploy preview del sitio de producción:** los almacenes Blobs son de todo el sitio y la prueba escribiría en sus datos.
- En ese sitio configura variables de prueba: contraseñas, secreto, las claves de prueba de Turnstile que publica Cloudflare y un WhatsApp ficticio.
- Despliega, abre `https://<sitio>.netlify.app/admin.html` en el celular y carga stock antes de probar la tienda.
- Así también se prueba el cron real de `expirar-pedidos`, el ETag en producción y Turnstile.

---

## 8. Lo no verificado y los riesgos

**No verificado:**

- Nada en Netlify publicado: el cron real de `expirar-pedidos`, el ETag de `getWithMetadata` en producción, Turnstile con claves reales, el `503` sin secreto, el tiempo límite de las funciones con muchos pedidos.
- El panel en un celular físico: solo se probó a 375 px emulado (navegador integrado y Chromium de Playwright, proyecto `movil-375`). Safari/WebKit no se probó.
- La migración V25 real: solo con datos sintéticos en tests y `dryRun` local. Se desconoce si hay datos de producción (pendiente 16).
- La funcionalidad de Productos, Precios, Ajustes, Reportes y Migración no está cubierta por E2E (solo carga y ausencia de scroll horizontal). Sí la cubren los tests de servidor y las pruebas manuales de C-front: `catalogSave` y Ajustes con `fetch` interceptado, y `price` y `stockBulk` reales con los mismos valores.
- La descarga real de los CSV: solo la cubren tests unitarios del escape.
- El aviso visible de `umbralSuperado` (cubierto por tests de servidor).

**Riesgos:**

- **Deploy preview sobre el sitio de producción escribiría en Blobs de producción** (son de todo el sitio). Probar en un sitio aparte.
- Sin transacciones en Blobs: un corte a mitad de una operación deja stock de menos (lado seguro); la expiración lo repara si la marca del pedido lo explica.
- Una carga masiva de 500 filas desplaza el historial de movimientos de stock (máximo 500); la auditoría conserva el resumen.
- El gancho `?ahora=` en local vence todos los pendientes del entorno local, y los E2E lo usan. Nunca funciona en producción (test).
- Las sesiones antiguas: el formato de cookie cambió en 1A y todos deben volver a entrar una vez. Los productos con foto base64 deben volver a subir la foto antes de guardarse.
- `npm audit`: 2 "high" en `toml` (solo desarrollo, vía netlify-cli).
- Textos nuevos del checkout y del panel pendientes de aprobación del cliente. El carrito aún dice "Continuar al pago →" y la privacidad menciona "comprobantes que adjuntes" (Fase 2 o cliente).
- Revisión legal de la venta de vapeadores y de la política de datos pendiente antes de abrir ventas.

---

## 9. Hallazgos de `/impeccable audit` (panel, móvil 375 px) para la Fase 2

Método: detector de Impeccable sobre `admin.html`, `css/admin.css` y `js/admin/**`, más mediciones en el navegador a 375 px en las 9 pestañas y en el detalle de un pedido (contraste, áreas táctiles, scroll horizontal, etiquetas, encabezados, foco). **No se aplicó ningún cambio de diseño.** El proyecto no tiene `PRODUCT.md` ni `DESIGN.md`; se tomó el código actual como referencia.

| #         | Dimensión                    | Puntaje   | Hallazgo clave                                                                                                                |
| --------- | ---------------------------- | --------- | ----------------------------------------------------------------------------------------------------------------------------- |
| 1         | Accesibilidad                | 3/4       | Contraste del texto secundario 8,3:1 sobre el panel; sin estilo de foco propio para botones y enlaces (depende del navegador) |
| 2         | Rendimiento                  | 3/4       | `backdrop-filter: blur(12px)` en la cabecera fija                                                                             |
| 3         | Theming                      | 2/4       | Tokens en `:root`, pero hay colores sueltos (`#45caff`, `#1ba9fc`, sombras `#000c`); solo tema oscuro                         |
| 4         | Responsive                   | 3/4       | Sin scroll horizontal y botones ≥ 44 px, pero cabecera fija + pestañas ocupan ~270 px antes del contenido                     |
| 5         | Integridad de implementación | 3/4       | Sistema coherente; brillo azul en el título (detector `dark-glow`)                                                            |
| **Total** |                              | **14/20** | **Bueno**                                                                                                                     |

**Veredicto de integridad: pasa.** El panel usa un sistema coherente (variables en `:root`, componentes `.primary`, `.ghost` y `.field` repetidos de forma consistente, tablas que se vuelven listas en móvil). El detector solo marcó el brillo del título y un texto de 11 px.

Hallazgos por severidad:

- **[P2] Cabecera fija y navegación ocupan un tercio de la pantalla.**
  - _Dónde:_ `header` (sticky, 127 px) y `#nav` (9 pestañas en 3 filas, 144 px) en `css/admin.css`.
  - _Impacto:_ en un celular de 812 px de alto el contenido empieza en ~400 px y la cabecera tapa el detalle al hacer scroll.
  - _Recomendación:_ cabecera compacta en móvil (solo marca + menú de sesión) y pestañas en una fila desplazable o barra inferior con las 4 más usadas. `/impeccable adapt`, luego `/impeccable layout`.
- **[P2] Desplegables de la pestaña Stock con 32 px de alto.**
  - _Dónde:_ los `<summary>` de "Por producto", "Pegar CSV" y "Sabores sin stock" (`js/admin/vistas/stock.js`).
  - _Estándar:_ cumplen WCAG 2.5.8 (≥ 24 px), pero quedan por debajo de los 44 px del resto del panel.
  - `/impeccable adapt`.
- **[P2] Colores fuera de los tokens.**
  - _Dónde:_ `#45caff` (foco de campos), `#1ba9fc` (brillo del título) y sombras `#0003`/`#0008`/`#000c` en `css/admin.css`.
  - _Recomendación:_ pasarlos a variables (`--focus`, `--glow`, `--shadow-*`) para el rediseño. `/impeccable document` y luego `/impeccable extract`.
- **[P3] Sin estilo de foco propio para botones, enlaces y `textarea`.**
  - _Detalle:_ solo `input` y `select` tienen `:focus` (línea ~198). Los botones dependen del anillo del navegador sobre fondo oscuro.
  - _Recomendación:_ `:focus-visible` común con el token de foco. `/impeccable polish`.
- **[P3] Texto de 11 px en mayúsculas en la cabecera.**
  - _Dónde:_ "PANEL DE OPERACIÓN · ACCESO PRIVADO", `header small`.
  - _Impacto:_ legible por contraste (8:1), pero pequeño en móvil. `/impeccable typeset`.
- **[P3] Formato de dinero distinto.**
  - _Detalle:_ el panel muestra `$ 31.000` (con espacio, `Intl`) y los mensajes de WhatsApp `$44.000`.
  - _Recomendación:_ unificar con un helper en `js/comun/formato.js`. `/impeccable polish`.
- **[P3] Brillo azul en el título y emoji ⚙️ en el `h1` del login.**
  - _Detalle:_ el detector `dark-glow` los marca como recurso genérico. Es identidad heredada: decidir en el rediseño. `/impeccable quieter`.
- **[P3] Sin `prefers-reduced-motion`.**
  - _Detalle:_ hoy casi no hay animaciones, así que el impacto es bajo; hay que tenerlo en cuenta si la Fase 2 añade movimiento.

**Lo que funciona bien:**

- Sin scroll horizontal en ninguna pestaña a 375 px ni a 1280 px.
- Todos los controles interactivos miden ≥ 44 px, salvo los 3 `summary`.
- Todos los campos tienen etiqueta.
- Contraste alto (texto secundario 8,3–9,5:1).
- `aria-live` en la vista y en el aviso, `nav` con `aria-label`.
- Tablas que se vuelven listas con `data-label` en móvil.
- Confirmación antes de las acciones que no se pueden deshacer.
- Los datos del servidor se pintan solo con `textContent`.

Orden sugerido para la Fase 2:

1. **[P2] `/impeccable adapt`:** cabecera y navegación compactas en móvil; `summary` de 44 px.
2. **[P2] `/impeccable document`:** crear `DESIGN.md` desde el código actual antes del rediseño.
3. **[P3] `/impeccable typeset`:** tamaños mínimos.
4. **[P3] `/impeccable polish`:** foco visible común y formato de dinero único.

Antes de todo eso conviene `/impeccable init` (el proyecto no tiene `PRODUCT.md`).

---

## 10. Pendientes del cliente

Lista completa y actualizada en `docs/PENDIENTES-CLIENTE.md`.

**Bloquean ventas:**

- (1) Número de WhatsApp.
- (2) Llave Nequi y titular.
- (3) Llave o alias Bre-B, si se usará.
- (4) Catálogo final.
- (5) Precios definitivos.
- (6) Inventario inicial real.
- (10) Política de envíos.
- (11) Cambios y devoluciones.
- (12) Verificación de edad al entregar.
- (13) Política de datos (Ley 1581) y revisión legal.
- (15) Dominio y sitio Netlify definitivo.
- (16) Si hay datos de producción que conservar.
- (20) Campos del formulario.

**No bloquean:**

- (7) Regla de Compra 5+: ¿5 por referencia o mezclando?
- (8) Máximo de 10 por sabor.
- (9) Horas de expiración.
- (14) Cédula.
- (17) Instagram y horarios.
- (18) Qué era `physical`.
- (19) Plantillas de WhatsApp.
- (21) Borrar los JPG tras la migración.
- (22) Tope de unidades y umbral de reservas.
- **Nuevos en 1C:**
  - (23) ¿`respaldo` debe ver reportes? (hoy no, ADR-027).
  - (24) Aprobar los textos del panel y los de las plantillas por defecto ("Hola, recibimos tu pedido {numero}…").
  - (25) Crear un sitio Netlify de pruebas separado del de producción para la prueba publicada.

---

## 11. Skills usadas

| Skill                                     | Dónde                                         | ¿Sirvió?                              | Por qué                                                                                                                                                                                                                                                                       |
| ----------------------------------------- | --------------------------------------------- | ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `agent-skills:code-review-and-quality`    | Orquestador, en todas las revisiones          | Sí, la más útil                       | Su paso de mutación ("invertir una condición y ver si algún test falla") detectó huecos en 1A/1B y confirmó en 1C que la lógica crítica de roles, CSV y carga masiva está cubierta. Obligó a leer el diff completo: en 1C se encontró así el fallo `EISDIR` del test de humo. |
| `agent-skills:test-driven-development`    | B-back, B-front, C-back, C-front, C-e2e       | Sí                                    | Los tests de plantillas, reportes, `stockBulk` y CSV se escribieron antes (C-back vio el rojo primero). El almacén falso en memoria permitió probar `ops` sin Netlify.                                                                                                        |
| `agent-skills:incremental-implementation` | A-front, B-front (asignada también a C-front) | Sí                                    | Entregas por partes verificables. En 1C el panel se rehízo pestaña por pestaña con verificación a 375 px; el reporte de C-front no detalla qué skills cargó.                                                                                                                  |
| `agent-skills:frontend-ui-engineering`    | A-front, B-front (asignada también a C-front) | Sí                                    | Sus reglas de móvil (≥ 44 px, tablas → listas, sin scroll horizontal) y de accesibilidad (etiquetas, `aria-live`) están en el brief de C-front y el audit las confirmó.                                                                                                       |
| `agent-skills:security-and-hardening`     | A-back, B-back (asignada también a C-back)    | Sí en 1A/1B; en 1C C-back no la cargó | En 1A/1B: `safePhoto`, Turnstile que falla cerrado y cookie. En 1C, los filtros por rol los cubrieron los tests y las mutaciones del orquestador.                                                                                                                             |
| `agent-skills:api-and-interface-design`   | B-back (asignada también a C-back)            | Indirectamente                        | En 1C sirvió más el contrato escrito por el orquestador antes de lanzar a los dos subagentes en paralelo que la skill misma (C-back no la cargó).                                                                                                                             |
| `agent-skills:source-driven-development`  | B-back, C-e2e, orquestador                    | Sí                                    | Context7 no estuvo disponible en ninguna sesión. Se usó la documentación oficial (docs.netlify.com: Blobs, Scheduled Functions; playwright.dev: `webServer`, `baseURL`) y evitó suposiciones (p. ej. que las Scheduled Functions no se invocan por URL en producción).        |
| `agent-skills:performance-optimization`   | A-front                                       | Sí                                    | HTML de 2,9 MB a 21 KB, fotos WebP, fuentes sin `@import`.                                                                                                                                                                                                                    |
| `agent-skills:code-simplification`        | A-back                                        | Parcial                               | Sirvió para quitar código muerto de `orders.mjs`/`site-config.mjs`.                                                                                                                                                                                                           |
| Playwright (`@playwright/test` 1.64)      | C-e2e                                         | Sí                                    | `webServer` con `env` resolvió el límite por IP en los E2E; dos proyectos (escritorio y 375 px) con la misma suite.                                                                                                                                                           |
| `impeccable` (`/impeccable audit`)        | Orquestador, al cierre del 1C                 | Sí, como reporte                      | El detector dio pocos falsos positivos (2 tipos). El valor real estuvo en las mediciones a 375 px que exige el método (áreas táctiles, foco, alto de la cabecera). Sin `PRODUCT.md` no puede evaluar la dirección visual: queda para la Fase 2.                               |
| `anthropic-skills:built-in-browser`       | Orquestador, C-front                          | Sí                                    | Verificación visual y de scroll a 375 px. Riesgo conocido: el navegador es compartido; en 1C cada agente usó su propia pestaña.                                                                                                                                               |
| Context7                                  | —                                             | No disponible                         | No estaba instalado en ninguna sesión; se sustituyó por la documentación oficial.                                                                                                                                                                                             |
| Ponytail (principio)                      | Todos                                         | Sí                                    | Ninguna dependencia nueva salvo `@playwright/test` (aprobada). Se reutilizaron `actualizar`, `claveStock`, `vistaPedido`, `waLink` y `formato.js` en lugar de duplicarlos. Queda un duplicado menor: el parser CSV de vista previa del panel y el del servidor.               |
