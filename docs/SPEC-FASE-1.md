# Spec y plan — Fase 1 (funcional)

Estado: **aprobado con ajustes (2026-10-26)**. Los ajustes de la §10 prevalecen sobre cualquier texto anterior de este documento. Base: `docs/DECISIONES.md` (ADR-001 a 012).

Fuentes técnicas consultadas (Context7 no estaba disponible en la sesión; se usó la documentación oficial):

- Netlify Scheduled Functions: `export const config = { schedule: '...' }` (cron UTC), límite 30 s, **solo corren en el deploy publicado**, no se invocan por URL en producción; en local se invocan con `netlify functions:invoke <nombre>` o por URL (solo depuración).
- Netlify Blobs: `getStore`, `get/getWithMetadata/set/setJSON` con `onlyIfMatch`/`onlyIfNew`, `list({ prefix })` (solo devuelve `key` y `etag`), claves ≤ 600 bytes, **sin transacciones entre claves** (last-write-wins). En local (`netlify dev`) usa un sandbox con consistencia fuerte.
- Playwright `webServer` (`command`, `url`, `reuseExistingServer`, `timeout`) + `use.baseURL`.

---

## 1. Objetivo

Dejar la tienda funcional con el flujo C (ADR-001 a 009): pedido creado y con stock reservado en el servidor, cierre por `wa.me`, expiración automática, panel operable desde el celular y pruebas E2E. Sin rediseño visual (Fase 2).

## 2. Fuera de alcance

Rediseño visual, chatbot o API de WhatsApp, pagos automáticos, cédula, gestión de usuarios/2FA desde el panel, cambios en las reglas de Compra 5+ o en precios/sabores.

## 3. Modelo de datos (Netlify Blobs)

Los almacenes antiguos **no se modifican ni se borran**. Se crean almacenes nuevos y una migración aditiva e idempotente copia los datos.

| Almacén                                   | Clave                              | Contenido                                                                          | Escritura concurrente                                   |
| ----------------------------------------- | ---------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `neblua-site-config-v23` (se mantiene)    | `site-v23`                         | Catálogo normal (`catalog`) y Compra 5+ (`cards`)                                  | `onlyIfMatch` + reintento                               |
| `neblua-pedidos-v31`                      | `pedidos/AAAA-MM/NV-AAMMDD-XXXXXX` | Un pedido por clave                                                                | `onlyIfNew` al crear, `onlyIfMatch` al cambiar estado   |
| `neblua-pedidos-v31`                      | `indice/pendientes`                | `{ numero: expiresAt }` de pedidos `pendiente_pago`                                | `onlyIfMatch` + reintento                               |
| `neblua-inventario-v31`                   | `inventario`                       | `{ "[id,sabor]": unidades disponibles }` + últimos movimientos                     | `onlyIfMatch` + reintento (atómico para varios sabores) |
| `neblua-ajustes-v31`                      | `ajustes`                          | WhatsApp, Nequi, Bre-B, titular, plantillas, horas de expiración, mensaje de envío | `onlyIfMatch`                                           |
| `neblua-auditoria-v31`                    | `AAAA-MM/<iso>-<uuid>`             | Un evento por clave (solo agregar)                                                 | sin conflicto                                           |
| `neblua-finance-v30` (se mantiene)        | `state`                            | Gastos                                                                             | igual que hoy                                           |
| `neblua-order-proofs-v25` (solo lectura)  | `<id>`                             | Comprobantes históricos                                                            | ninguna (ADR-005)                                       |
| `neblua-product-images-v30` (se mantiene) | `<uuid>`                           | Fotos subidas desde el panel                                                       | igual que hoy                                           |

**Por qué el inventario es un solo blob:** reservar varios sabores debe ser atómico y Blobs no tiene transacciones entre claves. Con ~100 claves de stock el blob es pequeño; `onlyIfMatch` + reintento garantiza que nunca se venda stock inexistente.

**Por qué un pedido por clave:** cambiar el estado de un pedido no compite con los demás; la vista pública **no lee pedidos**; el panel lista por mes con `list({ prefix: 'pedidos/AAAA-MM/' })`; el código `NV-AAMMDD-…` permite encontrar la clave directamente.

**Orden de escritura (sin transacciones):** al crear, primero se reserva el inventario y luego se escribe el pedido; si falla la escritura del pedido, se devuelve el stock. Al expirar o cancelar, primero se cambia el pedido (`onlyIfMatch`, marca `stockReservado:false`) y luego se suma el stock. Ante una caída a mitad de camino el error queda del lado seguro (stock de menos, nunca sobreventa) y queda registrado en movimientos y auditoría.

### Pedido

```js
{
  numero: 'NV-261026-A1B2C3', creadoEn, actualizadoEn, expiraEn,
  estado: 'pendiente_pago' | 'pago_confirmado' | 'enviado' | 'entregado' | 'cancelado' | 'expirado',
  cliente: { nombre, celular, ciudad, direccion },
  items: [{ id, marca, modelo, sabor, modo: 'normal'|'bulk', cantidad, precio, subtotal, costo }],
  total, unidades, stockReservado: true,
  pago: { metodo: 'nequi'|'breb'|null, confirmadoPor, confirmadoEn },
  envio: { transportadora, guia, enviadoEn, entregadoEn },
  historial: [{ en, por, de, a, nota }],
  consentimientos: { mayorDeEdadEn, privacidadEn },
  migradoDesde: null | 'v25'
}
```

`costo` y datos de pago financieros nunca se envían al rol `encargado`.

### Transiciones permitidas

| De                | A                 | Quién                                                  | Efecto en stock        |
| ----------------- | ----------------- | ------------------------------------------------------ | ---------------------- |
| `pendiente_pago`  | `pago_confirmado` | principal, respaldo (elige Nequi o Bre-B)              | ninguno (ya reservado) |
| `pendiente_pago`  | `cancelado`       | principal, respaldo                                    | libera                 |
| `pendiente_pago`  | `expirado`        | sistema (programada o revisión perezosa)               | libera                 |
| `pago_confirmado` | `enviado`         | principal, respaldo, encargado (transportadora y guía) | ninguno                |
| `pago_confirmado` | `cancelado`       | principal                                              | libera                 |
| `enviado`         | `entregado`       | principal, respaldo, encargado                         | ninguno                |

Cualquier otra transición se rechaza en el servidor. Las devoluciones después de `enviado` siguen siendo manuales (fuera de alcance).

### Migración desde `neblua-orders-v25` (aditiva, solo manual)

**Nunca se ejecuta sola.** La lanza el rol `principal` con `ops` `action:'migrateV25'`; con `dryRun:true` solo lista lo que copiaría (conteos y números de pedido) sin escribir nada. Es idempotente (`onlyIfNew` por clave). Marca de finalización: `neblua-pedidos-v31/migracion/v25`. Copia inventario, ajustes (`nequiKey`, mensaje de envío) y cada pedido con este mapeo de estados:

| V25                                            | V31                                                                   |
| ---------------------------------------------- | --------------------------------------------------------------------- |
| `pendiente_pago`, `pago_en_revision`           | `pendiente_pago` sin reserva (`stockReservado:false`, no expira solo) |
| `confirmado`, `preparando`, `pendiente_cambio` | `pago_confirmado`                                                     |
| `enviado`, `entregado`, `cancelado`            | igual                                                                 |

Los comprobantes antiguos siguen visibles en el panel como "histórico".

## 4. API (contratos entre front y back)

**Público**

- `GET /.netlify/functions/site-config` → `{ catalog: Producto[], cards: Producto[], updatedAt }`. Solo `publicado` y `agotado`. `Producto = { id, brand, model, puffs, description, price, flavors, photo, photoBox, sample, accent, status, order }`. Nunca `cost`.
- `GET /.netlify/functions/orders?view=public` → `{ inventory: { "[id,sabor]": n }, whatsapp: '57…', turnstileSiteKey }`. No lee pedidos.
- `POST /.netlify/functions/orders` `{ action:'create', customer:{ nombre, celular, ciudad, direccion }, items:[{ id, flavor, qty, mode }], adult:true, privacyConsent:true, website:'', turnstileToken }` → `201 { order:{ numero, total, expiraEn, items:[{ marca, modelo, sabor, modo, cantidad, subtotal }] } }`. Errores `400/409/429` con `{ error }`.

**Panel (`ops`, con sesión)**: `view=orders&month=AAAA-MM&estado=…&q=…`, `view=order&numero=…`, `action:'transition'`, `view=inventory`, `action:'stock'` (+/−/ajuste), `action:'stockBulk'` (CSV o lista), `action:'price'` (edición rápida, auditada), `action:'catalogSave'`, `action:'uploadPhoto'`, `view|action settings`, `view=reports` (Nequi y Bre-B por separado), `expenses`, `audit`, `action:'expireNow'` (principal; ejecuta la misma lógica que la programada).

**Programada**: `netlify/functions/expirar-pedidos.mjs`, `schedule: '*/15 * * * *'`. Además, el panel ejecuta la misma revisión al listar pedidos (respaldo si la programada falla).

## 5. Mensaje a WhatsApp (ADR-003)

Formato único en `js/tienda/whatsapp.js`:

```
Pedido NV-261026-A1B2C3
• LOST MARY OS5000 · Mexican Mango × 5 (Compra 5+)
• DEATH ROW Death Row 5000 · Lush Ice × 2
Total: $155.000
```

Sin nombre, teléfono ni dirección. Destino: el WhatsApp de Ajustes; mientras no exista, la variable `NEBLUA_WHATSAPP_DEFAULT`. El número sale del código y del HTML.

La plantilla "Enviar datos de pago" del panel (editable en Ajustes) admite `{numero}`, `{total}`, `{nequi}`, `{breb}`, `{titular}` y abre `wa.me/<celular del cliente>`.

## 6. Reglas que propongo (confirmar con el OK)

1. **Sabor sin stock registrado = agotado.** Es la única regla compatible con la reserva (ADR-007): sin un número real no se puede reservar ni evitar sobreventa. Para que un deploy nuevo no "parezca roto": la tienda muestra la etiqueta "Agotado" en vez de deshabilitar sin explicación, el panel muestra un aviso con los sabores sin stock y la carga masiva (CSV o formulario) se resuelve en un paso.
2. **Seguimiento del pedido por el cliente en la web** ("Consultar mi último pedido"): **se elimina**. El seguimiento pasa a WhatsApp con el código (menos superficie y menos datos personales).
3. **Formulario** (ajustado, §10.6): nombre, celular, ciudad, dirección y el opcional "Barrio / indicaciones", más las casillas de mayoría de edad y privacidad y el honeypot. Se quitan departamento y correo.
4. **Fotos JPG antiguas**: se conservan en `assets/catalogo/` porque el catálogo guardado en Blobs de producción podría apuntar a ellas. La tienda usa las WebP nuevas.
5. **Forzar expiración en pruebas**: la función programada acepta `?ahora=<ISO>` **solo si** `NETLIFY_DEV === 'true'`. En producción se ignora.
6. **`physical`**: en la V30 era un precio $5.000 menor que el precio web en todas las referencias, no se mostraba ni se usaba. Mi lectura: precio de venta en tienda física/presencial. Se elimina del front; queda como pregunta al cliente (pendiente 18).

---

## 7. Plan por checkpoints

### Checkpoint 1A — Base sana (tareas 1 a 4)

| Tarea                 | Aceptación verificable                                                                                                                                                                                                                                                                                                   |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1. Rendimiento        | `index.html` < 300 KB (hoy 2,9 MB); 0 `data:image` en HTML/CSS/JS; logo en `assets/marca/logo.webp` < 100 KB; catálogo en WebP; fuentes con `<link rel="preconnect">` + `<link rel="stylesheet">` (sin `@import`)                                                                                                        |
| 2. Catálogo unificado | No existen `PRODUCTS`, `BULK_PRICES` ni tarjetas de producto escritas en el HTML; se pintan desde `site-config` con `<template>`; se borran `catalogo-defaults.json` y `wholesale-defaults.json` (y sus headers en `netlify.toml`); sin `physical`                                                                       |
| 3. Bugs               | Producto `agotado` visible con botón deshabilitado y etiqueta; sabor sin stock con "Agotado"; `description` y `photoBox` visibles; agregar al carrito muestra toast y actualiza contador sin saltar; sin textos de prueba; carrito antiguo (`neblua-vape-v13-preview-cart`) migra a `neblua-carrito-v1` sin perder ítems |
| 4. Seguridad          | `src` del carrito escapado (o vía DOM); `safePhoto` con patrón estricto; cookie sin `stamp`; Turnstile falla cerrado si hay site key sin secret; sin código muerto en `orders.mjs`/`site-config.mjs`; bloque temporal de `eslint.config.js` eliminado                                                                    |

**Cierre 1A:** HTML < 300 KB, `npm run lint` con 0 errores y 0 avisos, `npm test` en verde, capturas antes/después en escritorio y móvil con la misma apariencia (las diferencias esperadas son solo las de la tarea 3).

### Checkpoint 1B — Flujo de pedido (tareas 5 y 6)

| Tarea                             | Aceptación verificable                                                                                                                                                                                             |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 5. Flujo C                        | Carrito → formulario mínimo → `POST create` → pantalla con código, total y botón "Abrir WhatsApp" con el mensaje del §5; sin checkout de 3 pasos, sin comprobantes, sin cotizar duplicado; número fuera del código |
| 6. Inventario y pedidos separados | Almacenes del §3; reserva atómica; expiración programada + perezosa; migración V25 idempotente; `view=public` no lee pedidos; tests unitarios de la lógica con un almacén falso en memoria                         |

**Cierre 1B:** con `npm run dev` creo un pedido, veo el enlace `wa.me` con el formato mínimo, veo el stock bajar, fuerzo la expiración y el stock vuelve.

### Checkpoint 1C — Panel y tests (tareas 7 y 8)

| Tarea    | Aceptación verificable                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 7. Panel | Usable a 375 px sin scroll horizontal. Pedidos (filtro por estado, búsqueda por código, transiciones, "Enviar datos de pago", "Confirmar pago" con método). Productos (crear, editar, ocultar, agotar, reordenar, foto comprimida en el navegador ≤ 400 KB). Stock (carga masiva CSV/formulario, +/−). Precios (edición rápida auditada). Ajustes (ADR-009). Reportes Nequi/Bre-B. Roles y auditoría intactos; `encargado` sin datos financieros (verificado contra respuestas del servidor) |
| 8. E2E   | Playwright: agregar al carrito; crear pedido y verificar el texto del `wa.me`; stock reservado; expiración; panel (login, confirmar pago, editar stock)                                                                                                                                                                                                                                                                                                                                      |

**Cierre 1C:** todos los E2E en verde, `/impeccable audit` del panel en móvil (solo reporte), `docs/RESUMEN-FASE-1.md`.

---

## 8. Reparto de subagentes

Reglas comunes de todos los briefs: no ejecutar `git add/commit/push`; no instalar dependencias sin avisar; no cambiar diseño visual ni textos comerciales salvo lo que pida la tarea; tocar solo los archivos listados; leer `CLAUDE.md`, `docs/DECISIONES.md` y este spec; usar las skills indicadas; devolver archivos cambiados, qué hizo, qué verificó y qué no pudo verificar. Yo reviso cada entrega con `code-review-and-quality`, corro lint, tests y `netlify dev`, y devuelvo al mismo subagente si no pasa (máximo 2 rondas).

### 1A — dos subagentes en paralelo (archivos disjuntos, contrato §4)

| Subagente   | Tareas                                 | Archivos permitidos                                                                                                                                                                           | Skills                                                                                                           |
| ----------- | -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| **A-front** | 1, 2 (front), 3, 4 (escape en carrito) | `index.html`, `css/tienda.css`, `js/tienda/**`, `assets/**` (solo agregar), `tests/humo.test.mjs`                                                                                             | incremental-implementation, performance-optimization, frontend-ui-engineering, test-driven-development, Ponytail |
| **A-back**  | 2 (back), 4                            | `netlify/functions/**`, `netlify.toml`, `catalogo-defaults.json` y `wholesale-defaults.json` (borrar), `eslint.config.js`, `js/admin/app.js` (solo código muerto), `tests/funciones.test.mjs` | security-and-hardening, code-simplification, test-driven-development, source-driven-development                  |

Yo: explicación de `physical`, revisión integral, comparación visual antes/después.

### 1B — dos subagentes en paralelo (contrato §4 y §5)

| Subagente   | Tareas                  | Archivos permitidos                                                                                                                                | Skills                                                                                                                            |
| ----------- | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| **B-back**  | 6 y parte servidor de 5 | `netlify/functions/**` (incluye `lib/` y `expirar-pedidos.mjs`), `tests/pedidos.test.mjs`, `.env.example`, `README.md` (solo sección de variables) | api-and-interface-design, source-driven-development (Blobs, Scheduled Functions), test-driven-development, security-and-hardening |
| **B-front** | 5 (tienda)              | `index.html`, `css/tienda.css` (solo lo necesario para el nuevo paso), `js/tienda/**`, `tests/humo.test.mjs`                                       | incremental-implementation, frontend-ui-engineering, test-driven-development                                                      |

### 1C — dos en paralelo y uno en secuencia

| Subagente   | Tareas                                                                                               | Archivos permitidos                                                                                           | Cuándo                      |
| ----------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | --------------------------- |
| **C-back**  | 7 (servidor): transiciones del panel, stock masivo, precios auditados, ajustes, reportes Nequi/Bre-B | `netlify/functions/ops.mjs`, `netlify/functions/lib/**`, `tests/ops.test.mjs`                                 | en paralelo con C-front     |
| **C-front** | 7 (panel)                                                                                            | `admin.html`, `css/admin.css`, `js/admin/**`                                                                  | en paralelo con C-back      |
| **C-e2e**   | 8                                                                                                    | `playwright.config.js`, `tests/e2e/**`, `package.json` (devDependency `@playwright/test` y script `test:e2e`) | después de C-back y C-front |

Skills C: api-and-interface-design, security-and-hardening (C-back); frontend-ui-engineering, incremental-implementation (C-front); test-driven-development + Playwright (C-e2e). Yo: `/impeccable audit` del panel en móvil y el resumen final.

**Dependencia nueva que requiere tu aprobación en 1C:** `@playwright/test` (devDependency) y la descarga del navegador Chromium (`npx playwright install chromium`, ~150 MB, fuera del repo).

## 9. Riesgos

- Las Scheduled Functions solo corren en el deploy publicado: en `netlify dev` la expiración se prueba invocándola a mano. La revisión perezosa del panel cubre fallos de la programada.
- Sin transacciones en Blobs: el orden de escritura del §3 evita la sobreventa, pero una caída a mitad de camino puede dejar stock de menos (se ve en movimientos y se corrige con un ajuste).
- Migración V25: no hay datos de producción confirmados (pendiente 16). Se prueba con un estado V25 sintético en el sandbox local.
- `netlify-cli` trae dos avisos "high" en una dependencia de desarrollo (`toml`); no afecta producción (`npm audit --omit=dev` = 0).

---

## 10. Ajustes aprobados (2026-10-26) — prevalecen sobre lo anterior

1. **Abuso de reservas**
   - Turnstile **obligatorio** al crear pedido. Falla cerrado: sin `NEBLUA_TURNSTILE_SECRET` se rechaza el pedido (503 con mensaje claro), **salvo** que la variable de servidor `NETLIFY_DEV` sea exactamente `"true"`. Esto vuelve obligatorias `NEBLUA_TURNSTILE_SITE_KEY` y `NEBLUA_TURNSTILE_SECRET` en producción.
   - Tope de unidades por pedido configurable en Ajustes (`maxUnidadesPorPedido`, defecto 30). Se valida en el servidor; el límite de 10 por sabor sigue igual.
   - Botón **"Cancelar y liberar stock"** en el panel para pedidos `pendiente_pago` (y `pago_confirmado`, solo principal).
   - Aviso en el panel cuando las unidades reservadas en pedidos pendientes superan `umbralReservas` (Ajustes, defecto 50).
2. **Reservas huérfanas**: el blob de inventario guarda, además del stock disponible, `reservas: { "NV-…": { items:[{ key, cantidad }], expiraEn } }`. La reserva se crea en la misma escritura atómica que descuenta el stock y se borra en la misma escritura que lo devuelve. La expiración (programada y de respaldo) libera también toda reserva vencida cuyo pedido **no exista**. Test obligatorio de ese caso.
3. **Conflictos de escritura condicional**: reintento con backoff (por ejemplo 50/150/400 ms + jitter), **máximo 3 intentos**. Si se agotan: el cliente ve "Hubo mucha demanda, intenta de nuevo" (HTTP 409) y se registra un evento en auditoría.
4. **Gancho `?ahora=`**: solo si `process.env.NETLIFY_DEV === 'true'`. Test que confirme que sin esa variable el parámetro se ignora.
5. **Migración V25 → v31**: solo manual, rol `principal`, con `dryRun` (§3). Cómo ejecutarla, en el README.
6. **Formulario**: campo opcional "Barrio / indicaciones" (`indicaciones`, máx. 160). Celular colombiano: 10 dígitos que empiezan por 3 (se aceptan espacios, guiones y prefijo `+57`/`57`), se guarda normalizado a 10 dígitos. El panel arma los `wa.me` anteponiendo `57`.
7. `docs/PENDIENTES-CLIENTE.md`: confirmar campos del formulario, qué era `physical`, y borrar los JPG tras confirmar la migración.
8. README: checklist de lanzamiento, con "cargar stock real ANTES de publicar el enlace" (regla sin stock = agotado).

Contrato actualizado (§4):

- `POST create` → `customer: { nombre, celular, ciudad, direccion, indicaciones? }`. Error de conflicto: `409 { error: 'Hubo mucha demanda, intenta de nuevo.' }`. Pedido por encima del tope: `400` con el tope en el mensaje.
- Ajustes nuevos: `maxUnidadesPorPedido`, `umbralReservas`.
- `ops`: `action:'cancel'` (libera stock), `action:'migrateV25'` con `dryRun`.

Reparto: el punto 1 (Turnstile obligatorio) va en **1A (A-back)**, con la tarea 4. El resto del punto 1 y los puntos 2, 3, 4, 5 y 6 van en **1B/1C** según el reparto de la §8. Los puntos 7 y 8 los hace el orquestador.

---

## 11. Requisitos adicionales del checkpoint 1B (2026-10-26) — prevalecen sobre lo anterior

1. **Helpers de formato compartidos** en `js/comun/formato.js` (ES module sin dependencias, importable por la tienda, el panel y los tests de Node), usados en **todas** las secciones: Marcas, Catálogo, Compra 5+, carrito, búsqueda, mensajes de WhatsApp y panel.
   - Nombre: no repetir la marca si el modelo ya la incluye ("DEATH ROW 5000", no "DEATH ROW Death Row 5000"). Reemplaza a `brandLinkName` del checkpoint 1A.
   - Puffs en formato corto: `17000` / `"17.000 puffs"` → `17K`, `5000` → `5K`.
   - Tests en `node:test`.
2. **Comparación visual** (orquestador) también del carrito, el buscador y la verificación de edad, en escritorio y a 375 px. Capturas de referencia tomadas antes de empezar 1B.
3. **409 local de Blobs**: B-back comprueba primero si una versión más nueva de netlify-cli lo corrige (sin modificar el proyecto; reporta). Si no, helper de lectura: usa el ETag de `getWithMetadata` cuando viene (producción) y **solo si falta** lo obtiene con `list({ prefix })` **antes** de leer los datos. Tests de ambos caminos con un almacén falso.
4. **dryRun de la migración** lista además los productos (de ambos catálogos) cuya `photo` o `photoBox` está en base64 y habrá que volver a subir.
5. **Indicador de configuración en el panel** (pestaña Resumen, visible para `principal`): Turnstile (configurado/falta), número de WhatsApp (Ajustes o variable por defecto), llaves de pago (Nequi/Bre-B), stock cargado (sabores con y sin stock). Si falta algo crítico (Turnstile, WhatsApp, al menos una llave de pago, stock en cero en todo el catálogo), aviso visible. Servidor: `ops` `view=configStatus` (solo booleanos y conteos, nunca valores secretos).
6. README: en el checklist de lanzamiento, configurar las variables de Turnstile **antes** del deploy.

### Reparto 1B (sustituye al de la §8 para este checkpoint)

| Orden                              | Subagente           | Tarea                                                  | Archivos permitidos                                                                                            |
| ---------------------------------- | ------------------- | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| 1 (en paralelo con B-back)         | **B-front**         | Helpers de formato (punto 1) aplicados en la tienda    | `js/comun/**`, `js/tienda/**`, `index.html`, `css/tienda.css`, `tests/humo.test.mjs`, `tests/formato.test.mjs` |
| 1                                  | **B-back**          | Tarea 6 y servidor de la 5, puntos 3, 4 y 5 (servidor) | `netlify/functions/**`, `tests/pedidos.test.mjs`, `tests/funciones.test.mjs`, `.env.example`                   |
| 2 (después de revisar los helpers) | **B-front** (mismo) | Tarea 5 en la tienda (flujo C)                         | igual que en el paso 1                                                                                         |
| 2 (en paralelo)                    | **B-panel**         | Helpers en el panel y el indicador del punto 5         | `admin.html`, `css/admin.css`, `js/admin/**`                                                                   |

Estado intermedio aceptado: en 1B el servidor del panel (`ops`) pasa a los almacenes nuevos; las pestañas del panel que no se rehacen hasta 1C (pedidos, inventario, ajustes) pueden quedar incompletas hasta el checkpoint 1C. El cierre de 1B se prueba con la tienda, la API y el indicador.

### Resultado del checkpoint 1B (desviaciones aceptadas)

- **Sin `indice/pendientes`**: las reservas del blob de inventario (`expiraEn` por número) cumplen la función de índice de pedidos pendientes.
- **Expiración que repara**: si una reserva vencida corresponde a un pedido cuya marca `stock` ya dice `liberado` (cancelado/expirado) o `consumido` (pagado/enviado/entregado), la expiración completa la operación interrumpida; en cualquier otro caso solo registra alerta.
- **409 local de Blobs**: ninguna versión publicada (netlify-cli 27.14.2, `@netlify/blobs` 11.1.6) envía `ETag` en GET local. `lib/blobs.mjs` usa el ETag de la lectura y solo si falta lo obtiene con `list()` antes de leer.
- **Número y mes del pedido en hora de Colombia** (UTC−5).
- `migrateV25` sin `dryRun:false` explícito se ejecuta en modo prueba.
- `ops` ya no tiene `view=payments` ni las acciones `payment`/`order` de V25; `reports` y `proof` leen V25 en solo lectura hasta 1C.

---

## 12. Checkpoint 1C — contrato del panel (2026-10-26)

Contrato escrito por el orquestador antes de lanzar C-back y C-front en paralelo. Decisiones en ADR-021 a 026.

Endpoint: `/.netlify/functions/ops` (cookie de sesión). Los POST llevan JSON `{ action, ... }` y el servidor exige `Origin` igual al del sitio. Errores siempre `{ error }` con 400/403/404/409. Lo que ya existe y no cambia se marca (=).

### Lecturas (GET `?view=`)

- (=) `dashboard&month=AAAA-MM` → `{ role, month, summary:{ porEstado, sinGuia, outOfStock, lowStock } }`.
- (=) `configStatus` (principal).
- `orders&month=AAAA-MM[&estado=…][&q=NV-…]` → `{ role, month, orders:[Pedido], reservadas, umbralSuperado }`.
  `reservadas`/`umbralSuperado` solo para principal y respaldo (el encargado no los recibe).
  `Pedido` = forma v31 (spec §3) filtrada por rol con `vistaPedido`: `numero, creadoEn, expiraEn, estado, cliente:{nombre, celular(10 díg.), ciudad, direccion, indicaciones?}, items:[{id, marca, modelo, sabor, modo, cantidad, precio?, subtotal?}], total?, unidades, pago?, envio?, historial, stock`.
  El encargado nunca recibe `total`, `pago`, `precio`, `subtotal`, `costo`. El respaldo nunca recibe `costo`.
- `order&numero=NV-…` → `{ order:Pedido, acciones:[estadoDestino…], mensajes:{ datosPago?, despacho? } }`.
  - `acciones`: transiciones permitidas para ESTE rol desde el estado actual (tabla del spec §3), p. ej. `['pago_confirmado','cancelado']`.
  - `mensajes.datosPago` (solo principal/respaldo y solo si `estado==='pendiente_pago'`): `{ celular:'57XXXXXXXXXX', texto }`, con la plantilla `datosPago` de Ajustes ya rellenada: `{numero}`, `{total}` (formato `$44.000`), `{nequi}`, `{breb}`, `{titular}` (titular de Nequi, si no, el de Bre-B). Llave vacía → texto `(no configurada)`.
  - `mensajes.despacho` (todos los roles, solo si `estado==='enviado'`): `{ celular, texto }` con `{numero}`, `{transportadora}`, `{guia}`.
  - El panel abre `https://wa.me/<celular>?text=<encodeURIComponent(texto)>` (puede importar `waLink` de `js/tienda/whatsapp.js`).
- `inventory` → `{ stock:{ "[id,sabor]": n }, reservadas, umbralSuperado, movimientos }` (=; movimientos solo principal).
- `catalog` (principal) → `{ catalog:[Producto], cards:[Producto] }` (= ; incluye `cost`).
- `reports&month=AAAA-MM` (solo principal; ADR-027 reemplaza el acceso de respaldo) → `{ report }`:
  ```
  { month, pedidos, porEstado:{…},
    ventas:{ total, nequi, breb, pedidosNequi, pedidosBreb },   // pedidos pago_confirmado|enviado|entregado del mes
    pendientes:{ pedidos, total },                              // pendiente_pago
    gastos,                                                     // gastos del mes (neblua-finance-v30)
    productos:[{ marca, modelo, sabor, modo, unidades, total }], // ordenado por unidades desc
    costos?, utilidad?, margen?                                 // SOLO principal
  }
  ```
  Marca y modelo separados (el panel arma el nombre con `nombreProducto`); se elimina `nombreDesdeTexto`.
- (=) `expenses`, `audit` (principal; v31 + V25 en solo lectura, `{ at, by, type, detail }`), `proof` (histórico V25).

### Acciones (POST)

- (=) `transition { numero, estado, datos? }` → `{ order }`. `datos.metodo` = `'nequi'|'breb'` para `pago_confirmado`; `datos.transportadora`, `datos.guia` para `enviado`; `datos.nota` opcional.
- (=) `cancel { numero, datos?:{ nota } }` → `{ order }` (libera o devuelve stock).
- (=) `stock { id, flavor, kind:'entrada'|'salida'|'ajuste', qty, note? }` (principal) → `{ stock }`.
- `stockBulk` (principal): `{ modo:'ajuste'|'entrada', filas:[{ id, sabor, cantidad }] }` **o** `{ modo, csv:'id,sabor,cantidad\n…' }` (encabezado opcional; separador `,` o `;`; sabores con coma entre comillas).
  Valida TODAS las filas contra el catálogo (normal + Compra 5+) antes de escribir; si alguna falla → `400 { error, errores:[{ fila, error }] }` y no se aplica nada. Si todas pasan → una sola escritura atómica del inventario → `{ aplicadas:n, cambios:[{ id, sabor, antes, despues }] }`. Máx. 500 filas. Auditoría con el conteo.
- `price` (principal): `{ catalogo:'normal'|'bulk', id, precio, costo? }` → `{ producto:{ id, price, cost } }`. Cambia solo ese producto de ese catálogo. Auditoría v31 `precio: <catálogo>/<id> $antes → $después` (el costo se audita sin mostrar valores al no-principal; el panel solo lo usa el principal).
- (=) `catalogSave { mode:'catalog'|'bulk', products:[…] }` (crear, editar, ocultar `status:'oculto'`, agotar `status:'agotado'`, reordenar con `order`). **Nuevo:** registra en auditoría v31 cada cambio de precio (`antes → después`) y productos agregados/quitados.
- (=) `uploadPhoto { image:'data:image/webp;base64,…' }` (≤ 400 KB; el panel comprime antes) → `{ url }`.
- (=) `settings { settings:{ whatsapp, nequi:{llave,titular}, breb:{llave,titular}, horasExpiracion, maxUnidadesPorPedido, umbralReservas, mensajeEnvio, plantillas:{ datosPago, despacho } } }` → `{ settings }`. `view=settings` (principal) → `{ settings, rolesConfigured }`.
- (=) `migrateV25 { dryRun }`, `expireNow`, `expense`.

### Permisos (resumen)

| Rol       | Pedidos                                                   | Datos de pago / totales | Stock        | Productos/Precios/Ajustes/Migración | Reportes        | Gastos |
| --------- | --------------------------------------------------------- | ----------------------- | ------------ | ----------------------------------- | --------------- | ------ |
| principal | todo                                                      | sí                      | ver y editar | sí                                  | sí (con costos) | sí     |
| respaldo  | confirmar pago, cancelar pendiente, enviar, entregar      | sí (sin costos)         | ver          | no                                  | no (ADR-027)    | sí     |
| encargado | solo pago_confirmado/enviado/entregado; enviar y entregar | nunca                   | ver          | no                                  | no              | no     |

### Resultado del checkpoint 1C (desviaciones aceptadas)

- **Errores con detalle:** `ops` devuelve el cuerpo completo del error (sin `status`), para que `stockBulk` entregue `errores`.
- **`errores[].fila`:** con `csv` es la línea del texto (el encabezado cuenta); con `filas`, la posición desde 1.
- **Sin celular válido no hay mensajes:** si el celular del pedido no se normaliza, `mensajes` viene vacío y el panel no muestra los botones de WhatsApp.
- **Pedidos sin método de pago** (migrados de V25): cuentan en `ventas.total`, no en `nequi` ni `breb`.
- **Filtros de pedidos en el navegador:** el panel pide el mes al servidor y filtra estado y código localmente; los parámetros `estado` y `q` del servidor siguen disponibles.
- **Stock para respaldo/encargado:** el panel toma los nombres del catálogo público (`site-config`); los productos ocultos aparecen con su id.
- **Bug corregido de la V30:** al guardar Compra 5+ el panel enviaba `mode:'cards'` y el servidor lo trataba como catálogo normal (sobrescribía el catálogo normal). Ahora envía `'bulk'`.
