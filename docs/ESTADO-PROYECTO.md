# Estado del proyecto — NEBLUA VAPE

Documento autocontenido para retomar el trabajo en una sesión nueva, sin haber visto las anteriores. Fecha: 2026-11-12. Si algo aquí contradice otro documento, manda este; avísalo y corrígelo.

## 1. Qué es

Tienda web de catálogo de vapeadores para un negocio de Guacarí (Valle del Cauca, Colombia). Producto con nicotina: solo mayores de 18. Repositorio privado `Heiner1905/Neblua_Vape`.

**Arquitectura "C" semi-manual (ADR-001; detalle en `docs/DECISIONES.md`, ADR-001 a 030):**

1. El cliente arma un carrito (catálogo normal y Compra 5+, con precios propios).
2. Llena un formulario mínimo: nombre, celular, ciudad, dirección y barrio opcional.
3. El servidor (Netlify Functions) valida, recalcula precios, reserva stock y crea el pedido `NV-AAMMDD-XXXXXX` en Netlify Blobs.
4. Se abre `wa.me` a la tienda con un mensaje mínimo (código, ítems y total; sin datos personales).
5. El dueño cierra la venta a mano: pago anticipado por Nequi o Bre-B, que confirma en el panel privado (roles `principal`, `respaldo`, `encargado`).

**Por qué:** un chatbot o la API de WhatsApp Business exigen webhooks y políticas de Meta difíciles para un producto restringido. Los enlaces `wa.me` evitan esa dependencia y el servidor sigue siendo la fuente de verdad de precios y stock.

**Stack:**

- HTML, CSS y JS vanilla con ES modules, sin frameworks.
- El build solo ensambla páginas con parciales y copia lo publicable a `dist/`.
- Netlify Functions y Blobs.
- GSAP 3.15.0 autoalojado, usado solo a través de `js/motion.js`.
- Tests con `node:test` y Playwright.

## 2. Estado actual exacto

| Fase                                | Estado                                                      | Referencia                                                   |
| ----------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------ |
| Fase 0 (base profesional)           | cerrada                                                     | `39b4986`                                                    |
| Fase 1 (1A, 1B, 1C)                 | cerrada                                                     | `docs/RESUMEN-FASE-1.md`                                     |
| Fase 1.5 (staging `neblua-staging`) | cerrada                                                     | `docs/RESUMEN-FASE-1.md` §8                                  |
| **Fase 2 (rediseño de la tienda)**  | **cerrada en `dev`** (falta iPhone y E2E remotos del panel) | `docs/RESUMEN-FASE-2.md`, `docs/SPEC-FASE-2.md`, `DESIGN.md` |

### Fase 2, tarea por tarea

| Tarea   | Qué                                                                                      | Estado                                                       | Commit                |
| ------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------ | --------------------- |
| Etapa A | Dirección de diseño, GSAP autoalojado, prototipos                                        | hecha                                                        | `9b5432e`             |
| 001     | Multipágina, build de parciales, rutas, E2E migrados                                     | hecha                                                        | `63beae7`             |
| 002     | Tokens, fuentes autoalojadas, CSS base                                                   | hecha                                                        | `43b62d1`             |
| 003     | Componentes, `js/motion.js`, mapa visual de productos                                    | hecha                                                        | `264f4a4`             |
| extra   | `motion.js` tolerante a que GSAP no cargue                                               | hecha                                                        | `819de68`             |
| 004     | Cabecera, panel/hoja del carrito, vuelo, `npm run semilla`                               | hecha                                                        | `63dc9eb`             |
| extra   | Recorte: cada página carga solo su JS                                                    | hecha                                                        | `512c6e9`             |
| 007     | Página de producto (chips, View Transition de la foto)                                   | hecha                                                        | `576be9b`             |
| 006     | Catálogo con filtros y Flip                                                              | hecha                                                        | `3539b36`             |
| 005     | Inicio: hero, neblina, destacados, Compra 5+, Cómo comprar                               | hecha; presupuesto resuelto y diseño cerrado (ADR-031 a 033) | `896a13d`             |
| 008     | Mayoristas (Compra 5+ solo surtida, ADR-036)                                             | hecha (lote 2, S03)                                          | `83dd834`             |
| 009     | Pedido de un paso y confirmación (riesgo alto; revisor sin contexto)                     | hecha (lote 4, S07)                                          | `6cbf5ec`             |
| 010     | Privacidad y 404                                                                         | hecha (lote 2, S04); nota interna quitada en el cierre       | `83dd834`             |
| 011     | Panel: 4 hallazgos, logo y diseño (S08 + S13) y métricas por rol (S12)                   | hecha (lote 4)                                               | `cb5b937`, `b5ec848`  |
| cierre  | Fuera `css/tienda.css` (S09), audit de Impeccable, Lighthouse, staging, `RESUMEN-FASE-2` | hecho en `dev`; faltan iPhone y E2E remotos del panel        | `e4beb0e` … `3e44c85` |

**Dónde quedamos (2026-11-12):** la Fase 2 está cerrada en `dev` (nada subido a `main`). Las 11 tareas y el cierre están hechos: ninguna página carga `css/tienda.css`, la escala volvió a los 16 px de `DESIGN.md`, el panel tiene métricas calculadas en el servidor por rol y `neblua-staging` tiene la versión de `dev` (desplegada el 2026-11-12, con noindex). Resultado por tarea, métricas y revisiones en `docs/RESUMEN-FASE-2.md`.

**Medido en staging** (Lighthouse 12.8.2 móvil): rendimiento 98–100, accesibilidad 100 y buenas prácticas 100 en las 6 páginas puntuables (la 404 no se puede puntuar); LCP 1,2–1,8 s, salvo Mayoristas (2,4–2,5 s, en el límite); CLS ≤ 0,002.

**Producción (ADR-038), publicada el 2026-11-12:** la tienda real corre en `aesthetic-muffin-79a834` con `main` = `3cafff3` (PR #3). Las 7 variables se cargaron con `scripts/configurar-produccion.sh`, sin `NOINDEX` ni `PEDIDOS_POR_HORA`.

- Verificado: §A5 de `docs/OPERACION.md` (200, 404 en lo interno, `x-robots-tag` solo en `/admin.html`), llave de Turnstile real (`0x…`) y pedido sin token rechazado (400). Ningún pedido real creado.
- Falta lo del cliente en el panel (Ajustes, catálogo, precios y **stock: hoy todo sale Agotado**), la prueba §C con él y desactivar los **Deploy Previews** de `aesthetic-muffin` (comparten sus Blobs).
- Más adelante, la mudanza a la cuenta del cliente: `docs/MUDANZA.md`, con `scripts/exportar-blobs.mjs` e `importar-blobs.mjs`. `verdant-kelpie` no se toca y **no está conectado a este repo** (confirmado por el dueño el 2026-11-12).

**Siguiente:** pruebas del iPhone (lista en `docs/RESUMEN-FASE-2.md` §7), E2E remotos del panel (poner las contraseñas de staging en `.env.staging`) y la operación del sitio real (`docs/OPERACION.md`).

## 3. Sitios de Netlify

| Sitio                     | Dueño                                            | Origen                                                        | ¿Despliega solo?                      | Notas                                                                                                                                                                                                                                                                                         |
| ------------------------- | ------------------------------------------------ | ------------------------------------------------------------- | ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `verdant-kelpie-68b274`   | cliente (no está en la cuenta del desarrollador) | V30 en producción; **no se toca** (ADR-038)                   | **No verificado**                     | Responde 401 (protegido). No se sabe si está conectado a este repo. Antes de cualquier push a `main`, el dueño debe revisar en su Netlify: Site configuration → Build & deploy → Repository. Sus Blobs tienen datos reales (`CLAUDE.md`, "Datos de producción").                              |
| `neblua-staging`          | desarrollador (`heiner1905`)                     | Sin repo conectado; deploy manual con `--site <Site ID>` (§4) | No                                    | Site ID `f7cb49dd-cfe5-4b69-9a64-498cd92d6992`. Variables: `NEBLUA_NOINDEX`, `NEBLUA_PEDIDOS_POR_HORA`, `NEBLUA_TURNSTILE_SITE_KEY`, `NEBLUA_WHATSAPP_DEFAULT` (las secretas no aparecen en `env:list`). Cabecera `x-robots-tag: noindex, nofollow` verificada.                               |
| `aesthetic-muffin-79a834` | desarrollador (`heiner1905`)                     | GitHub `Heiner1905/Neblua_Vape`, rama **`main`**              | **Sí: cada push a `main` lo publica** | Site ID `fbc637d6-6eae-4123-9a6c-32e3ee377f9e`. **Producción provisional (ADR-038):** sin noindex a propósito. Las variables se cargan con `scripts/configurar-produccion.sh`; hasta el primer deploy de `main` con ellas, los pedidos fallan (503) y el panel no deja entrar. Blobs propios. |

Comprobado el 2026-10-30 con `npx netlify sites:list --json`, `env:list` (solo nombres) y `curl -I`.

## 4. Correr, probar y desplegar

```bash
npm install
```

```bash
npm run dev
```

- `npm run dev` construye `dist/`, vigila cambios y levanta `netlify dev` en http://localhost:8888, con Blobs locales en `.netlify/blobs-serve`. Copia `.env.example` a `.env` con contraseñas de prueba; nunca reales.
- `npm run semilla`, con el servidor arriba: deja 20 unidades por sabor en los Blobs **locales** y se niega con cualquier destino que no sea localhost. Úsalo antes de cada prueba manual.
- Calidad: `npm run lint`, `npm run format:check`, `npm test` (`node:test`, 403 tests) y `npm run test:e2e` (Playwright, escritorio y 375 px; levanta su propio `netlify dev` en el puerto 8888, que debe estar libre).
- Build: `npm run build` → `dist/` solo con lo publicable (ADR-028); lo comprueba `tests/humo.test.mjs`.
- Staging, siempre con `--site` (README → "Deploy: staging y producción por separado"):

```bash
npx netlify deploy --prod --site f7cb49dd-cfe5-4b69-9a64-498cd92d6992
```

Con el nombre (`--site neblua-staging`) la CLI actual falla en el build ("Failed retrieving site data… Not Found"); con el Site ID funciona. `--build` ya es el comportamiento por defecto.

- E2E contra staging: `E2E_BASE_URL=https://neblua-staging.netlify.app E2E_TURNSTILE_TOKEN=XXXX.DUMMY.TOKEN.XXXX E2E_ENV_FILE=.env.staging npm run test:e2e`. `.env.staging` existe (ignorado por git) con los nombres de las 3 contraseñas vacíos: sin ellas, los E2E del panel y de roles se omiten.
- Producción del cliente: no se despliega desde aquí hasta cerrar la Fase 2, pasar staging y la checklist del README.

## 5. Modo de trabajo (vigente)

- **Solo Claude:** el asistente principal es director y QA; implementan subagentes Claude con un brief sacado de `docs/SPEC-FASE-2.md`. El brief lleva objetivo, criterios, archivos permitidos, skills, prohibiciones y qué devolver.
- **Modelos:** Sonnet para riesgo bajo (010, 011); Opus para medio y alto (008, 009). Máximo 2 subagentes en paralelo, con archivos disjuntos.
- **Revisión:** el director revisa cada entrega con `agent-skills:code-review-and-quality`, con máximo 2 rondas devolviendo al mismo subagente. La 009 y todo lo que toque el flujo de pedido lleva además un revisor nuevo, sin contexto y en solo lectura.
- **Tests:** solo el director toca los tests existentes, respetando el contrato `data-prueba` (`docs/SPEC-FASE-2.md` §5).
- **QA por tarea:**
  - lint, tests y format en verde;
  - capturas a 1440 y 375 px, normal y con movimiento reducido, contra `DESIGN.md` y el prototipo B (`docs/prototipos/hero-b.html`);
  - solo se animan `transform` y `opacity`;
  - presupuesto de JS medido;
  - E2E completos si se tocan flujos.
- **Git:** obreros y subagentes en solo lectura. El director hace commits y push en `dev` (autorizado por el dueño el 2026-11-08); a `main` no se sube nada sin su orden.
- **Inicio:** se implementa con el flujo manual `orquestador-agy` v1 y Argon (ver `CLAUDE.md`, "Modo de trabajo"); los insumos viven en `.orquesta/inicio/`.
- **Animación:** quien anima carga `docs/gsap.md` y usa solo los helpers de `js/motion.js`. Fuera del inicio, las páginas lo piden con `movimiento()` de `js/tienda/movimiento.js`.
- **Incidente de agy y `orq.py` (retirados):**
  - agy headless aborta la sesión con cada comando denegado y no tiene `node` en su sandbox;
  - `orq.py` guarda el esquema JSON como veredicto cuando la respuesta viene vacía.

  Detalle en `docs/lecciones.md` y `docs/HANDOFF.md` §1.

## 6. Riesgos abiertos y lo no verificado

- **`aesthetic-muffin-79a834` es producción provisional (ADR-038)** y aún no tiene variables: hasta correr el script y desplegar `main`, la tienda se ve pero no recibe pedidos (§3).
- Deploy Previews activos en `aesthetic-muffin`: el PR #3 generó uno, y los previews escriben en los Blobs de producción. Desactivarlos (_Build & deploy → Deploy Previews → None_) y preferir el merge local.
- Nada de la Fase 2 está probado en Safari o iPhone. Los E2E remotos de la tienda pasan en staging; los del panel y roles esperan las contraseñas de staging en `.env.staging`. Las pruebas del iPhone van en el cierre (lista en `docs/HANDOFF.md`, incluido arrastrar la hoja del carrito con el dedo).
- Lighthouse medido en staging (§2). Mayoristas queda en el límite de LCP: la mejora es servir fotos de Compra 5+ más livianas (decisión del dueño, toca assets).
- No se vio en Chrome real con grabación la View Transition de la foto (catálogo → producto); solo se comprobó que la foto recibe su `view-transition-name`.
- Pedido: si la red se cae justo después de crear el pedido y el cliente reintenta, se crea un segundo pedido (falta idempotencia en el servidor; existía antes de la Fase 2).
- Métricas: el respaldo puede sumar Nequi + Bre-B y obtener las ventas totales; Rentabilidad muestra margen del 100 % mientras el catálogo no tenga costos (decisiones del dueño pendientes).
- Textos nuevos (párrafo del hero, Cómo comprar, 404) son borradores que el cliente valida en staging.
- Pendientes del cliente, varios bloqueantes para vender (WhatsApp, Nequi, Bre-B, catálogo y precios, inventario, política de envíos, revisión legal…): `docs/PENDIENTES-CLIENTE.md`. Lo urgente ahí: el sitio de producción V30 publica todo el repo.

## 7. Prompt para retomar en una sesión nueva

```text
Retomamos NEBLUA. La Fase 2 está cerrada en dev. Antes de hacer nada, lee en este orden: docs/ESTADO-PROYECTO.md, CLAUDE.md, docs/RESUMEN-FASE-2.md y docs/PENDIENTES-CLIENTE.md (y docs/OPERACION.md si ya existe).

Verifica el estado real y repórtame en 5 líneas si algo no coincide con ESTADO-PROYECTO.md:
- git log --oneline -6 y git status (rama y si está limpio).
- npm run lint, npm test y npm run format:check (todo debe estar en verde).

A main no se sube nada sin mi orden expresa: cada push a main despliega.
```

## 8. Limpieza del 2026-10-30 (commit `c54dfe3`)

- **Borrado:**
  - `docs/legacy/` (V30);
  - el prototipo A (`hero-a.html` y sus 7 capturas);
  - `.agents/` (skills de terceros, que se reinstalan desde `greensock/gsap-skills` y `emilkowalski/skills`) y `skills-lock.json`;
  - `AGENTS.md` (sus convenciones pasaron a `CLAUDE.md`);
  - `.claude/agents/rescate-opus.md`;
  - la sección del orquestador en `CLAUDE.md`.
- **Movido:**
  - `.agents/rules/gsap.md` → `docs/gsap.md` (actualizado a la carga con `import()`);
  - `.agents/rules/lecciones.md` → `docs/lecciones.md`.
- **Conservado a propósito:**
  - `assets/catalogo/*.jpg` (catálogo guardado en producción);
  - `assets/marca/logo.webp` (sin uso hoy; pendiente 26 del cliente);
  - `css/tienda.css` (retirado después, en el cierre de la Fase 2, commit `e4beb0e`);
  - `.impeccable/config.json`;
  - `.orquesta/` en local (ignorado; tiene el hook de git).
- **Peso:** los archivos versionados pasaron de 6,78 MB a 6,39 MB. `.git` sigue en ~14 MB, porque el historial se conserva.
