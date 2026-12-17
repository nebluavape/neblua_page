# Decisiones de arquitectura (ADR)

Registro corto de decisiones. Cada entrada: contexto, decisión y consecuencias. Una decisión solo se cambia agregando una entrada nueva que la reemplace.

Fecha de las decisiones 1–12: 2026-10-26. Estado: **aceptadas**.

---

## ADR-001 · Arquitectura "C" semi-manual con WhatsApp

- **Contexto:** se evaluó conectar un chatbot de WhatsApp. Exige API de WhatsApp Business, webhooks y cumplir políticas de comercio de Meta para un producto restringido.
- **Decisión:** no hay chatbot, ni API de WhatsApp, ni webhooks. WhatsApp se usa solo con enlaces `wa.me` que abren personas (cliente o dueño).
- **Consecuencias:** cero dependencia de Meta en el servidor; la confirmación de pagos y la comunicación son manuales. El panel genera los mensajes para reducir errores.

## ADR-002 · Flujo del cliente

- **Decisión:** carrito → formulario mínimo (nombre, celular, ciudad, dirección) → el servidor valida, recalcula precios, **reserva stock** y crea el pedido `NV-AAMMDD-XXXXXX` → se abre `wa.me` al número de la tienda con un mensaje mínimo.
- **Consecuencias:** el navegador nunca define precios ni disponibilidad. El pedido existe en el servidor antes de abrir WhatsApp.

## ADR-003 · Mensaje mínimo hacia WhatsApp

- **Decisión:** el mensaje contiene solo el código de pedido, los ítems (referencia, sabor, cantidad) y el total. Sin dirección, teléfono ni otros datos personales; esos quedan en el servidor. El formato vive en un único módulo y siempre incluye la línea fija `Pedido NV-XXXXXX` para buscarlo en el chat.
- **Consecuencias:** un solo lugar para cambiar el formato; los datos personales no viajan por URLs.

## ADR-004 · Flujo del dueño en el panel

- **Decisión:** el dueño ve el pedido → botón **Enviar datos de pago** abre `wa.me` al celular del cliente con una plantilla (total, llave Nequi y/o Bre-B, código) → el cliente envía el comprobante por chat → el dueño marca **Pago confirmado** → **Enviado** → **Entregado**.
- **Consecuencias:** la verificación del dinero sigue siendo manual y humana.

## ADR-005 · Se elimina la subida de comprobantes y el checkout de 3 pasos

- **Decisión:** el sitio web ya no recibe comprobantes ni tiene los pasos datos → revisión → pago.
- **Consecuencias:** se deja de almacenar imágenes de comprobantes (menos datos sensibles). El almacén `neblua-order-proofs-v25` queda solo como histórico; no se borra sin autorización.

## ADR-006 · Estados del pedido

- **Decisión:** `pendiente_pago`, `pago_confirmado`, `enviado`, `entregado`, `cancelado`, `expirado`.
- **Consecuencias:** los pedidos históricos con estados anteriores (`pago_en_revision`, `confirmado`, `preparando`, `pendiente_cambio`) requieren un mapeo de migración que se define en la Fase 1.

## ADR-007 · Reserva de stock con expiración

- **Decisión:** al crear el pedido se reserva el stock. Si el pago no se confirma en N horas (configurable en el panel, por defecto 24), el pedido pasa a `expirado` y libera el stock. Se implementa con una Netlify Scheduled Function.
- **Consecuencias:** evita sobreventa entre pedido y pago; un pedido abandonado bloquea stock como máximo N horas.

## ADR-008 · Compra 5+ usa el mismo carrito

- **Decisión:** Compra 5+ se agrega al carrito único. Se elimina el botón duplicado "Cotizar por WhatsApp".
- **Consecuencias:** un solo camino de compra; las reglas de Compra 5+ (mínimo 5 por referencia, máximo 10 por sabor) siguen pendientes de ratificar por el cliente.

## ADR-009 · Todo lo configurable vive en Ajustes del panel

- **Decisión:** número de WhatsApp, llave Nequi, llave Bre-B, titular, plantillas de mensajes y horas de expiración se editan en **Ajustes**. Nada de esto se escribe en el código.
- **Consecuencias:** el código no contiene datos reales del negocio; los valores por defecto son placeholders.

## ADR-010 · Stack

- **Decisión:** HTML/CSS/JS vanilla con ES modules **sin build** + Netlify Functions + Netlify Blobs. Sin frameworks.
- **Consecuencias:** los ES modules no cargan desde `file://`; el desarrollo local se hace con `netlify dev`. La simulación local por `file://` deja de existir.

## ADR-011 · Una sola fuente de verdad del catálogo

- **Decisión:** el catálogo vive en Netlify Blobs; los valores por defecto están en `netlify/functions/catalog-defaults.mjs`. Se eliminan las copias en el HTML/JS y los JSON sin uso.
- **Consecuencias:** la tienda pinta los productos desde la API; sin backend no hay catálogo.

## ADR-012 · Datos pendientes del cliente como placeholders

- **Decisión:** llaves de pago, catálogo final, envíos y similares se cargan como placeholders editables en el panel y se listan en `docs/PENDIENTES-CLIENTE.md`.
- **Consecuencias:** el sitio puede desplegarse para pruebas sin datos reales; no se abre a ventas hasta completar los pendientes.

---

Decisiones 13–20: tomadas durante los checkpoints 1A y 1B de la Fase 1 (2026-10-26). Estado: **aceptadas**. Detalle técnico en `docs/SPEC-FASE-1.md` §6, §10 y §11.

## ADR-013 · Sabor sin stock registrado = agotado

- **Contexto:** la reserva de stock (ADR-007) necesita un número real por sabor.
- **Decisión:** un sabor sin registro en el inventario cuenta como 0 (agotado) en la tienda, en el servidor, en el dashboard y en el indicador de configuración (una sola función, `resumenStock`). La tienda muestra "Agotado" en vez de deshabilitar sin explicación.
- **Consecuencias:** un deploy nuevo muestra todo agotado hasta cargar stock; el checklist de lanzamiento exige cargar el stock real **antes** de publicar el enlace, y el panel lo avisa.

## ADR-014 · Inventario con reservas por pedido y expiración que repara

- **Decisión:** el blob `neblua-inventario-v31/inventario` guarda `stock` (disponible) y `reservas` (`{ numero: { items, expiraEn } }`); la reserva se crea y se borra en la misma escritura atómica que mueve el stock. No existe un índice aparte de pendientes: las reservas lo son. La expiración (programada cada 15 min y perezosa al listar pedidos en el panel) libera reservas vencidas de pedidos `pendiente_pago` y las **huérfanas** (pedido inexistente); si la marca `stock` del pedido indica una operación interrumpida (`liberado` o `consumido`), la completa; en otro caso solo registra alerta.
- **Consecuencias:** nunca hay sobreventa; un fallo a mitad de camino deja stock de menos (lado seguro) y se repara solo o queda en auditoría.

## ADR-015 · Escritura condicional con reintentos y ETag local

- **Decisión:** toda escritura en Blobs usa `lib/blobs.mjs`: `onlyIfMatch`/`onlyIfNew`, **máximo 3 intentos** con espera creciente (50/150 ms + jitter). Si se agotan, el cliente ve "Hubo mucha demanda, intenta de nuevo." (409) y se registra en auditoría. El ETag se toma de la lectura; **solo si falta** (el BlobsServer local de `netlify dev` no lo envía en GET/HEAD) se obtiene con `list({ prefix })` antes de leer.
- **Consecuencias:** el mismo código funciona en producción y en local; en producción no se llama a `list`.

## ADR-016 · Turnstile obligatorio y gancho de pruebas acotado

- **Decisión:** crear pedido exige Turnstile; sin `NEBLUA_TURNSTILE_SECRET` el servidor rechaza (503), salvo que `NETLIFY_DEV === 'true'` (solo `netlify dev`). La función programada acepta `?ahora=<ISO>` **solo** con `NETLIFY_DEV === 'true'`; cualquier otro valor se ignora.
- **Consecuencias:** las variables de Turnstile son obligatorias en producción y deben configurarse antes del deploy.

## ADR-017 · Formulario mínimo, sin seguimiento web y topes configurables

- **Decisión:** el formulario pide nombre, celular (10 dígitos que empiezan por 3, guardado normalizado; el panel antepone 57 al armar `wa.me`), ciudad, dirección y "Barrio / indicaciones" opcional (máx. 160), más casillas de edad y privacidad. Se eliminan departamento, correo y el seguimiento del pedido en la web (pasa a WhatsApp con el código). Ajustes incluye `maxUnidadesPorPedido` (defecto 30) y `umbralReservas` (defecto 50, aviso en el panel); el panel tiene "Cancelar y liberar stock".
- **Consecuencias:** menos datos personales y menos superficie de ataque; el cliente debe confirmar los campos (pendiente 20).

## ADR-018 · Migración V25 → v31 manual con modo prueba

- **Decisión:** la migración nunca corre sola; solo `principal`, por `ops` `action:'migrateV25'`. Sin `dryRun:false` explícito corre en modo prueba: lista conteos, números de pedido y productos con foto en base64 a volver a subir. Es idempotente (`onlyIfNew` + marca `migracion/v25`) y no modifica los almacenes V25. Mapeo de estados en el spec §3.
- **Consecuencias:** los JPG antiguos se conservan hasta confirmar la migración en producción (pendiente 21).

## ADR-019 · Helpers de formato compartidos

- **Decisión:** `js/comun/formato.js` (sin DOM ni dependencias) es la única fuente para mostrar nombres (`nombreProducto`: no repetir la marca si el modelo la incluye) y puffs (`puffsCorto`/`puffsTexto`: "17K"), además de `normalizarCelular` y `fechaHoraColombia`. Lo usan la tienda, los mensajes de WhatsApp y el panel.
- **Consecuencias:** "DEATH ROW 5000" y "5K puffs" en todas las secciones; el servidor debe enviar marca y modelo por separado (en 1C, quitar el parche `nombreDesdeTexto` del panel).

## ADR-020 · Detalles operativos

- Número y mes del pedido (`NV-AAMMDD-…`, clave `pedidos/AAAA-MM/…`) en **hora de Colombia** (UTC−5).
- Se elimina el "Cotizar por WhatsApp" de cada tarjeta de Compra 5+; se mantiene el bloque general "Cotizar tu pedido al por mayor" (varias referencias) con el número de Ajustes, oculto si no hay número.
- Sin número de WhatsApp configurado, la tienda oculta todos los enlaces de WhatsApp y muestra un aviso en la pantalla del pedido.
- La foto en base64 ya no se acepta al guardar el catálogo (`safePhoto` estricto); las fotos se suben con `uploadPhoto`.

---

Decisiones 21–26: tomadas durante el checkpoint 1C de la Fase 1 (2026-10-26). Estado: **aceptadas**. Contrato completo en `docs/SPEC-FASE-1.md` §12.

## ADR-021 · El servidor decide las acciones y arma los mensajes del panel

- **Contexto:** el panel necesitaba saber qué botones mostrar y armar el mensaje "Enviar datos de pago" con llaves que el rol `respaldo` no puede leer en Ajustes.
- **Decisión:** `ops view=order` devuelve `acciones` (transiciones permitidas para ese rol, derivadas de la misma tabla `TRANSICIONES`) y `mensajes.datosPago` / `mensajes.despacho` ya rellenados con las plantillas de Ajustes (`lib/plantillas.mjs`). El panel solo arma el `wa.me` con `waLink`. `datosPago` nunca va al `encargado`.
- **Consecuencias:** una sola fuente de permisos y de formato; las llaves de pago no viajan al navegador del encargado.

## ADR-022 · Carga masiva de stock todo o nada

- **Decisión:** `ops action:'stockBulk'` acepta lista o CSV (`,` o `;`, encabezado opcional, comillas), valida **todas** las filas contra ambos catálogos y aplica en **una** escritura condicional del inventario; si una fila falla responde `400 { errores:[{ fila, error }] }` sin escribir nada. Máx. 500 filas; sabor repetido = error.
- **Consecuencias:** nunca queda una carga a medias. Una carga de 500 filas desplaza el historial de movimientos (máx. 500 guardados); la auditoría conserva el resumen.

## ADR-023 · Precios: edición rápida auditada, por catálogo

- **Decisión:** `ops action:'price'` cambia precio (y costo opcional) de un producto de **un** catálogo (`normal` o `bulk`), con auditoría v31 `antes → después`. `catalogSave` también audita cambios de precio y productos agregados o quitados. El costo se audita sin valores.
- **Consecuencias:** los precios de Compra 5+ y del catálogo normal nunca se copian entre sí; todo cambio de precio queda en Historial.

## ADR-024 · Reportes sobre pedidos v31

- **Decisión:** `view=reports` calcula sobre los pedidos v31 del mes (mes del número, hora de Colombia): ventas `pago_confirmado|enviado|entregado` con **Nequi y Bre-B por separado**, pendientes, gastos (`neblua-finance-v30`, solo lectura) y productos con marca y modelo separados. `respaldo` ve el reporte sin costos, utilidad ni margen; `encargado` no lo ve. Se elimina el parche `nombreDesdeTexto`.
- **Consecuencias:** los reportes ya no leen V25; los pedidos migrados sin método de pago cuentan en el total pero no en Nequi ni Bre-B.

## ADR-025 · Límite de pedidos por IP configurable

- **Decisión:** variable `NEBLUA_PEDIDOS_POR_HORA` (entero 1–1000; vacía o inválida = 8). Los E2E la suben a 1000 en el servidor que arranca Playwright.
- **Consecuencias:** en producción no hace falta configurarla; sirve para pruebas o para ajustar el anti-abuso sin tocar código.

## ADR-026 · Panel en módulos sin `innerHTML` y `ops` con contexto inyectable

- **Decisión:** el panel se divide en `js/admin/{app,api,dom,logica,imagen,configuracion}.js` y `js/admin/vistas/*.js`; los datos del servidor se pintan solo con `textContent` (helper `h`). La lógica pura (CSV seguro contra fórmulas, filtros, botones, compresión, formularios) se prueba con `node:test`. `ops.mjs` usa `ctx.store` en todos los almacenes y exporta `vistaGet`/`accion` para probarlos con el almacén falso. Las fotos se comprimen en el navegador a WebP ≤ 400 KB.
- **Consecuencias:** sin build ni frameworks (ADR-010); el panel se prueba por unidad y por E2E (Playwright, `tests/e2e`).

---

Decisiones 27 en adelante: Fase 1.5 (staging), 2026-10-26. Estado: **aceptadas**.

## ADR-027 · Reportes solo para el principal (reemplaza en parte a ADR-024)

- **Contexto:** en el checkpoint 1C se dejó que `respaldo` viera Reportes sin costos. `CLAUDE.md` y el spec definen a `respaldo` como "pagos y gastos".
- **Decisión:** `ops view=reports` responde 403 a `respaldo` y a `encargado`; la pestaña Reportes solo se muestra al principal. El resto de ADR-024 sigue vigente.
- **Consecuencias:** se pregunta al cliente si `respaldo` debe ver reportes (pendiente 23); habilitarlo es un cambio de una condición en `ops.mjs` y una en `js/admin/logica.js`, con sus tests.

## ADR-028 · Se publica solo `dist/` con una lista explícita

- **Contexto:** `netlify.toml` publicaba la raíz del repositorio (`publish = "."`). Al preparar el deploy de staging se vio que eso publicaba en la web `docs/`, `CLAUDE.md`, los tests, el código de las funciones y, si existía, `playwright-report/` (sus trazas pueden contener el cuerpo del login). Venía de la V30 y afectaba también a producción.
- **Decisión:** `npm run build` (`scripts/build.mjs`, sin dependencias) copia solo `index.html`, `admin.html`, `css/`, `js/` y `assets/` a `dist/`, sin archivos ocultos; Netlify publica `dist/`. `[dev] publish = "."` mantiene `netlify dev` sin build. Test en `tests/humo.test.mjs`.
- **Consecuencias:** un archivo público nuevo fuera de esas carpetas debe agregarse a `PUBLICOS` en `scripts/build.mjs`. Las funciones siguen en `netlify/functions` (Netlify las empaqueta aparte).

## ADR-029 · Consistencia fuerte en todos los almacenes de la lógica del servidor

- **Contexto:** en staging (Netlify publicado) los E2E mostraron que un pedido recién creado o cambiado no aparecía en `ops view=orders`: la lista usa `store.list()`, que no acepta `consistency` por llamada y, con la consistencia eventual por defecto, puede tardar hasta 60 s. En `netlify dev` no se ve porque el sandbox local siempre es fuerte. Verificado en el código de `@netlify/blobs` 10.7.13: `list()` usa la consistencia del almacén.
- **Decisión:** `lib/contexto.mjs` crea los almacenes con `getStore({ name, consistency: 'strong' })`; así lecturas, ETag y listas de pedidos, inventario, ajustes y auditoría van al endpoint sin caché.
- **Consecuencias:** lecturas algo más lentas en el panel y la tienda a cambio de datos al día (el volumen del negocio lo permite).
- **Fuera de `lib/contexto.mjs`:**
  - `site-config` (catálogo público) **no** usa consistencia eventual: su único acceso es un `get` del blob `site-v23` con `consistency: 'strong'` por llamada (`netlify/functions/site-config.mjs`), no hace `list()`, y su respuesta lleva `Cache-Control: no-store`. Un cambio de precio o de catálogo guardado en el panel se ve en la tienda en la siguiente carga. No se cambió a la forma de almacén para no tocar una función pública que ya era correcta.
  - `media` (fotos subidas) sigue eventual a propósito: cada foto tiene una clave UUID nueva y nunca se reescribe, así que no hay versiones viejas que servir.
  - `auth` (`neblua-login-guard-v30`, límite de intentos de login) sigue con la forma anterior; queda como mejora menor.

## ADR-030 · Staging no se indexa; producción sí

- **Decisión:** `scripts/build.mjs` escribe `dist/_headers` con `X-Robots-Tag: noindex, nofollow` para todas las rutas **solo** si la variable de build `NEBLUA_NOINDEX` es exactamente `true`. Se define únicamente en el sitio de staging; producción nunca la tiene. El panel (`admin.html`) ya tenía `noindex` propio en `netlify.toml` y en su `<meta>`, en todos los entornos.
- **Consecuencias:** test en `tests/humo.test.mjs` (con y sin la variable). El checklist de lanzamiento exige comprobar con `curl -I` que la tienda de producción **no** devuelve `X-Robots-Tag`.

## ADR-031 · WhatsApp siempre visible, con botón flotante

- **Contexto:** las ventas se cierran por WhatsApp. El dueño decidió el 2026-11-08 que el acceso debe verse siempre; reemplaza la decisión "sin botón flotante" del 2026-10-30.
- **Decisión:** ícono de WhatsApp en la cabecera (escritorio y móvil, sin esconderlo en el menú) y en el pie, más un botón flotante en las páginas de la tienda. El número sale de Ajustes (`/orders?view=public`) y nunca del código: sin número válido, ningún enlace se muestra. El mensaje es un saludo corto sin datos personales, armado con `waLink` de `js/tienda/whatsapp.js`.
- **Consecuencias:** el flotante se oculta en `/pedido` y con el carrito, el menú o un modal abiertos, para no competir con la acción principal. Sube cuando aparece la barra fija de producto y reserva espacio al final del pie. `--whatsapp` deja de ser exclusivo del botón de la confirmación.

## ADR-032 · Hero con rotación de productos y video de neblina

- **Contexto:** el dueño pidió el 2026-11-08 que el hero rote varias referencias con humo detrás, sin perjudicar el LCP ni el móvil.
- **Decisión:** rotan las referencias de `REFERENCIAS_HERO` que tengan stock, cada ~4,5 s, con pausa por interacción. Video opaco teñido con `multiply` en un grupo aislado: el blend contra la página bajó a 45 fps en la medición. Los clips van a 600×338 y 270×480 y la foto entrante se hace visible desde `scale .86`, porque Chrome registraba el primer cuadro del video y las fotos rotadas como nuevo LCP. La IA solo genera ambiente; el producto siempre es la foto real.
- **Consecuencias:** se relaja la regla de un solo momento coreografiado para esta rotación. Con reduced motion, sin GSAP o con ahorro de datos, producto fijo y póster. Con una referencia queda fija; con ninguna, composición de marca sin "Agotado".

## ADR-033 · Se descarta el barrido de humo entre productos (clip C)

- **Contexto:** se probó un clip de humo que cruzara la pantalla como transición, con la condición de tapar por completo el cambio de producto, ser fluido en móvil y no empeorar LCP ni Lighthouse.
- **Decisión:** se descarta. El clip llega como máximo al 97 % de la pantalla y ningún cuadro tapa por completo la zona del producto. Sobre la tienda solo se puede mezclar con blend de pantalla, que deja ver el producto a través del humo y es la opción más costosa; el video con canal alfa no sirve en Safari.
- **Consecuencias:** queda la transición con neblina de GSAP (`cambioHero`).

## ADR-034 · La rotación del hero no se detiene con el mouse

- **Contexto:** el dueño pidió el 2026-11-10 que la rotación y el video sigan aunque el puntero esté encima, y que haya una forma visible de detenerlos (WCAG 2.2.2). Reemplaza la "pausa por interacción" de ADR-032.
- **Decisión:** se quita la pausa por puntero. El foco solo pausa si es de teclado y está en los controles del hero. Un botón de pausa con `aria-pressed` detiene rotación, video y neblina hasta que la persona reanude; aparece también con una sola referencia. Se mantienen las pausas por pestaña oculta, hero fuera de pantalla y diálogo abierto. Un arrastre aplaza el cambio mientras dura; el vuelo al carrito no necesita pausa porque el producto se agrega antes de volar.
- **Consecuencias:** con movimiento reducido, sin GSAP o con ahorro de datos no hay botón, porque nada se mueve. La neblina se pausa con el evento `neblina:pausa`, sin que el módulo diferido importe `motion.js`. Los controles solo se repintan si cambia la navegación, para no quitar el foco de teclado cuando llega el stock.

## ADR-035 · Logo oficial y nombre público NEBLUA VAPE

- **Contexto:** el dueño entregó el logo oficial (`assets/marca/logo.webp`, "NEBLUA VAPE") y el 2026-11-10 decidió que ese es el nombre público. Se cierra el wordmark tipográfico provisional.
- **Decisión:** versiones WebP con transparencia generadas aparte del original: cabecera 1x y 2x (48 px de alto, 11,9 KB a 2x) y grande 1x y 2x para el pie y la verificación de edad. Títulos, metas, pie, aviso de edad, saludos de WhatsApp y panel pasan a NEBLUA VAPE.
- **Consecuencias:** el logo no se precarga y el LCP sigue siendo la foto del hero. El de pie y edad carga en diferido. El favicon y el ícono de app no cambian sin decisión del dueño. El estilo chorreado del logo debe revisarse junto con la revisión legal pendiente (regla de no apelar a menores).

## ADR-036 · Compra 5+ solo surtida

- **Contexto:** el cliente pidió el 2026-11-10 quitar la elección de sabores en Compra 5+. Quien quiera sabores específicos escribe por WhatsApp.
- **Decisión:** en `/mayoristas` la persona elige solo las unidades (desde 5). `js/tienda/reparto.js` asigna esas unidades, lo más parejo posible, a los sabores con stock, respetando el máximo de 10 por sabor. El carrito guarda líneas con sabores reales y el panel las muestra como una sola línea "Surtido" por referencia. El servidor, sus validaciones y el mensaje de WhatsApp no cambian.
- **Consecuencias:** la reserva de stock sigue siendo exacta por sabor, y el mensaje del pedido lista los sabores asignados, que es lo que el dueño despacha. Se retiran el selector por sabor y la barra de progreso de esa página. `/pedido` agrupa el surtido en la TASK-009.

## ADR-037 · Compra 5+ del inicio sin animación de scroll

- **Contexto:** el dueño pidió el 2026-11-10 ir al grano: la sección anclada al scroll hacía esperar para ver las 5 unidades y el precio.
- **Decisión:** las 5 unidades, el precio por mayor y el botón se ven desde el primer momento. Cuando la escena entra a pantalla, las unidades hacen una ola corta con CSS, una sola vez y en menos de 5 s. Reemplaza el momento 2 de ScrollTrigger de ADR-032.
- **Consecuencias:** queda un solo ScrollTrigger, el del hero. La ola no necesita botón de pausa (WCAG 2.2.2) y con movimiento reducido no corre.

## ADR-038 · Producción provisional en `aesthetic-muffin-79a834` y mudanza posterior al cliente

- **Contexto:** el dueño decidió el 2026-11-12 abrir ventas sin esperar el Netlify del cliente. No hay datos de la V30 que conservar.
- **Decisión:** la tienda real se publica en `aesthetic-muffin-79a834` (Site ID `fbc637d6-6eae-4123-9a6c-32e3ee377f9e`), que publica `main` desde GitHub. Es producción: **sin** `NEBLUA_NOINDEX` y sin `NEBLUA_PEDIDOS_POR_HORA`. Las variables se cargan con `scripts/configurar-produccion.sh`, que pide los secretos sin eco y nunca los escribe en el repo ni en la salida. `verdant-kelpie-68b274` (V30 del cliente) no se toca. No hay migración V25 → v31.
- **Consecuencias:** más adelante el repo pasa a la cuenta de GitHub del cliente y la tienda a su propio Netlify, copiando los almacenes v31 (plan en `docs/MUDANZA.md`). Hasta entonces los pedidos reales viven en los Blobs de `aesthetic-muffin`. Las fotos livianas de Mayoristas (LCP en el límite) quedan como mejora opcional.

## ADR-039 · Cumplimiento para abrir ventas: ficha técnica y condiciones de compra

- **Contexto:** la Resolución SIC 30838 de 2025 exige mostrar en línea, antes de comprar, la información técnica y de seguridad de los vapeadores, y la Ley 1480 obliga a identificar al vendedor e informar retracto, garantía, reversión del pago y PQR. El dueño revisó el 2026-12-16 las brechas (`docs/SPEC-CUMPLIMIENTO.md`).
- **Decisión:** cada producto tiene una `ficha` opcional (batería, potencia, vida útil, recargable, accesorios) y hay una página general `/informacion-producto`. La página `/condiciones` informa vendedor (datos desde Ajustes, nunca en el repo), retracto solo con el producto sellado (excepción de bienes de uso personal, art. 47), garantía por defecto de fábrica de 15 días desde la entrega, reversión del pago y PQR. La ficha incompleta no bloquea publicar: el panel avisa. La edad sigue con autodeclaración (aviso y casilla), sin fecha de nacimiento ni registro del documento. Posiciones del negocio: la venta en línea está permitida, el catálogo es información del producto, Compra 5+ es un combo y no una promoción.
- **Consecuencias:** el abogado revisa la redacción de `/condiciones` antes de abrir ventas. Riesgo aceptado: la SIC consideró insuficiente la sola autodeclaración de edad en otras plataformas (diciembre de 2025).

## ADR-040 · Repositorio y sitio del negocio, en limpio

- **Contexto:** el dueño decidió el 2026-12-16 trabajar solo con las cuentas del negocio (GitHub `nebluavape`, su Netlify y su Cloudflare) y retirar la producción provisional de ADR-038. No hay datos reales en `aesthetic-muffin` que copiar.
- **Decisión:** el código pasa a `nebluavape/neblua_page` con un solo commit inicial, sin el historial anterior. La tienda se publica en el Netlify del negocio desde `main`, sin deploy previews ni branch deploys; no hay sitio de staging: las pruebas son locales. Se retiran del repo los docs de las fases (specs, resúmenes, handoff, lecciones, prototipos), la migración V25 → v31 (código, botón del panel y tests), la página de muestras de componentes, la guía y los scripts de mudanza, las JPG sin uso y `.impeccable`. `ESTADO-PROYECTO.md` y `PENDIENTES-CLIENTE.md` se funden en `docs/OPERACION.md`; el contrato `data-prueba` pasa a `CLAUDE.md`. `configurar-produccion.sh` exige `--site`.
- **Consecuencias:** los ADR anteriores se conservan como historia y pueden citar documentos que ya no están. `aesthetic-muffin`, `neblua-staging` y el repo anterior se retiran después de que el sitio del negocio esté funcionando.
