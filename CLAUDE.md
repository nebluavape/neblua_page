# CLAUDE.md — NEBLUA VAPE

Contexto y reglas para cualquier asistente que trabaje en este repositorio. Idioma de trabajo: español (Colombia).

## Qué es

Tienda web de catálogo para un negocio de vapeadores de Guacarí (Valle del Cauca, Colombia). El cliente arma un
carrito, el servidor crea un pedido y la venta se cierra **manualmente por WhatsApp** (pago anticipado por Nequi o
Bre-B, verificado por el dueño). Producto restringido a mayores de 18 años.

Repositorio privado `nebluavape/neblua_page` (ramas `main` y `dev`; se trabaja en `dev`). La tienda vive en el
Netlify del negocio (`nebluavape.netlify.app`, plan gratis), conectado a `main` (ADR-040). **Punto de partida para retomar: `docs/OPERACION.md`.** No
afirmar que la tienda acepta pedidos reales sin comprobarlo en el sitio publicado.

## Stack

- HTML + CSS + JavaScript vanilla con **ES modules, sin framework** (ADR-010). Única librería de frontend: **GSAP
  3.15.0** autoalojada en `js/vendor/`.
- Backend: **Netlify Functions** (Node, ESM) + **Netlify Blobs** (`@netlify/blobs`).
- Desarrollo local: `npm run dev` (los ES modules no cargan desde `file://`).
- Calidad: ESLint (flat config) + Prettier. Tests: `node --test` (`tests/*.test.mjs`) y Playwright E2E
  (`tests/e2e/*.spec.js`).

## Estructura

```text
paginas/*.html           Páginas: inicio, catalogo, producto, mayoristas, pedido, privacidad, condiciones,
                         informacion-producto y 404
parciales/*.html         Cabeza, cabecera, pie, carrito y globales (búsqueda, aviso de edad); el build los inserta
                         donde la página dice <!-- @parcial nombre -->
admin.html               Panel privado (la seguridad está en el servidor, no en el HTML)
css/                     base.css (tokens), componentes.css, navegacion.css, paginas/*.css, admin.css
js/comun/formato.js      Helpers sin DOM compartidos por tienda, panel y tests
js/motion.js             Única puerta a GSAP (DESIGN.md §6.8); tolera que GSAP no cargue
js/tienda/               Módulos de la tienda; cada página importa solo lo suyo (paginas/<pagina>.js)
  catalogo.js            Carga y normaliza el catálogo desde site-config (sin DOM), ficha técnica incluida
  carrito.js             Estado del carrito y reglas (Compra 5+, límites, stock público)
  pedido.js              Checkout de un paso, POST /orders, pantalla de pedido creado
  whatsapp.js            Único lugar donde se arman mensajes wa.me
js/admin/                Panel: app, api, dom (h() con textContent), logica (pura), vistas/*.js (una por pestaña)
assets/                  Fotos (WebP), logo, fuentes y video de la neblina del hero
netlify/functions/       auth, orders (público), ops (panel), media, site-config, catalog-defaults, expirar-pedidos
netlify/functions/lib/   Lógica del servidor con store inyectable: blobs, inventario, pedidos, expiracion, ajustes,
                         auditoria, catalogo, estado-config, celular, contexto, plantillas, csv, reportes
scripts/build.mjs        Ensambla paginas/ + parciales/ en dist/ y copia SOLO lo público (ADR-028)
scripts/dev.mjs          Build + vigilancia + netlify dev
scripts/semilla.mjs      20 unidades por sabor en los Blobs LOCALES (se niega fuera de localhost)
scripts/configurar-produccion.sh  Variables del sitio en Netlify; secretos sin eco, nunca en el repo
docs/OPERACION.md        Puesta en marcha, panel, prueba punta a punta, publicación y pendientes del negocio
docs/DECISIONES.md       ADRs (leer antes de cambiar arquitectura)
docs/SPEC-CUMPLIMIENTO.md  Base legal de la ficha técnica y las condiciones de compra (ADR-039)
docs/gsap.md             Reglas de GSAP del proyecto (para quien anima)
DESIGN.md, PRODUCT.md    Fuente de verdad visual y de producto
```

## Comandos

```bash
npm install          # dependencias
npm run dev          # tienda, panel y funciones en local (http://localhost:8888)
npm run lint         # ESLint
npm run format       # Prettier (escribe)
npm test             # tests
npm run test:e2e     # E2E (antes: npx playwright install chromium)
npm run semilla      # stock de prueba en los Blobs locales (con npm run dev arriba)
```

Variables de entorno: ver `.env.example` y `docs/OPERACION.md` §A3. Nunca en el código ni en git.

## Decisiones vigentes (detalle en docs/DECISIONES.md)

1. Arquitectura semi-manual: sin chatbot, sin API de WhatsApp, sin webhooks; solo enlaces `wa.me`.
2. Flujo: carrito → formulario mínimo (nombre, celular, ciudad, dirección, barrio opcional) → el servidor valida,
   recalcula, reserva stock y crea `NV-AAMMDD-XXXXXX` → `wa.me` a la tienda.
3. Mensaje a WhatsApp: código, ítems y total. **Sin datos personales.** Línea fija `Pedido NV-XXXXXX`.
4. Panel: "Enviar datos de pago" (wa.me al cliente) → "Pago confirmado" → "Enviado" → "Entregado".
5. Estados: `pendiente_pago`, `pago_confirmado`, `enviado`, `entregado`, `cancelado`, `expirado`.
6. Stock reservado al crear el pedido; expira a las N horas (Ajustes, defecto 24) con Scheduled Function.
   Sin stock registrado = agotado. Turnstile obligatorio.
7. Configurable solo en Ajustes: WhatsApp, Nequi, Bre-B, titular, datos del vendedor, plantillas, horas.
8. Catálogo: una sola fuente (Blobs; defaults en `catalog-defaults.mjs`). Ficha técnica opcional por producto.
9. Cumplimiento (ADR-039): `/condiciones` (retracto solo sellado, garantía de 15 días), `/informacion-producto`,
   edad por autodeclaración.

## Reglas de negocio (no cambiar sin confirmación del dueño)

- Dos catálogos independientes: **catálogo normal** y **Compra 5+**, con precios distintos. Nunca mezclar ni copiar
  precios entre ellos.
- Compra 5+: mínimo 5 unidades **de la misma referencia**, **solo surtido** (ADR-036); máximo 10 por sabor sumando
  ambas modalidades.
- Precios, sabores, fotos y nombres: no modificarlos sin indicación expresa.
- Pago anticipado; el envío lo paga el cliente al recibir. Una captura no prueba el pago: confirmación manual.
- Roles: `principal` (todo), `respaldo` (pagos y gastos), `encargado` (solo despacho; **nunca** costos, gastos ni
  utilidades). Los permisos se verifican en el servidor.
- No borrar pedidos ni registros históricos: archivar.

## Reglas de diseño (detalle en DESIGN.md)

1. `DESIGN.md` manda en lo visual y el movimiento; `PRODUCT.md`, en el producto. Si algo los contradice, se pregunta.
2. Colores, tipografía, espaciado, radios y sombras solo por token. Ningún hex suelto fuera de `:root`. Chakra Petch
   solo en titulares y precios; lo demás en DM Sans.
3. El único color saturado de cada escena es el `--glow` del producto; nunca en texto ni en fondos de botón.
4. Un solo momento coreografiado: la entrada del hero del inicio y su rotación (ADR-032). Nada aparece al hacer
   scroll; ScrollTrigger solo en el hero.
5. Solo se animan `transform` y `opacity`. Hover y presión son CSS. GSAP solo dentro de `js/motion.js`.
6. Todo efecto en `gsap.matchMedia()` con versión reducida; `prefers-reduced-motion` deja todo visible y quieto.
7. Presupuesto por página: JS inicial ≤ 60 KB gzip (el inicio hasta 65 KB); LCP < 2,5 s; Lighthouse móvil ≥ 90.
   El panel no carga GSAP.
8. Todo control con los estados de la matriz §8 (default, hover, focus-visible, active, disabled, cargando). Foco
   con `--hielo`; nunca `outline: none` sin reemplazo.
9. Áreas táctiles ≥ 44 px; texto ≥ 12 px; campos de 16 px.
10. Alertas, toasts, modales y errores con los componentes de §9. Prohibidos `alert()`, `confirm()` y `prompt()`.
11. Sin clichés: eyebrows en mayúsculas, numeraciones decorativas, palabra del titular en otro color, flechas en
    botones, glifos o emoji como íconos, glassmorphism, `backdrop-filter`, blobs. Sin motivos gamer.
12. Vender sin mentir: precio, stock y "Quedan N" vienen del servidor; sin reseñas ni urgencia inventada.
13. Nada que apele a menores ni motivos gráficos copiados de las marcas vendidas.
14. Cada cambio visual se revisa con capturas a 1440 y 375 px (y con movimiento reducido si anima).

## Contrato `data-prueba` (lo usan los E2E; nadie lo quita)

`contador-carrito`, `abrir-carrito`, `panel-carrito`, `linea-carrito`, `total-carrito`, `unidades-carrito`,
`hacer-pedido`, `tarjeta-producto`, `selector-sabor`, `agregar`, `limite-sabor`, `form-pedido`, `registrar-pedido`,
`pedido-creado`, `codigo-pedido`, `enlace-whatsapp`, `dialogo-edad`. Se mantienen los nombres accesibles de
"Soy mayor de 18", "Salir", "Registrar mi pedido" y "Agregar al carrito".

## Reglas de trabajo

- **Git:** commits convencionales (`feat:`, `fix:`, `refactor:`, `chore:`, `docs:`, `test:`) en `dev`. **A `main`
  no se sube nada sin orden expresa del dueño:** cada push a `main` publica la tienda.
- Después de cada cambio: `npm run lint`, `npm test` y `npm run format:check`; si toca carrito, pedido o rutas, también
  `npm run test:e2e`. Reportar qué se verificó.
- No agregar frameworks ni dependencias sin preguntar. Reutilizar lo existente.
- No cambiar diseño visual ni textos comerciales sin avisar. Si algo es ambiguo, preguntar una sola cosa concreta.
- Consultar la documentación oficial de Netlify Functions, Netlify Blobs y Playwright antes de usar sus APIs.
- **Nunca** escribir llaves, contraseñas, tokens ni números reales (teléfono, Nequi, Bre-B, NIT) en código, docs o
  commits. Placeholders: `3000000000`.
- **Datos:** los almacenes Blobs del sitio (`neblua-pedidos-v31`, `neblua-inventario-v31`, `neblua-ajustes-v31`,
  `neblua-auditoria-v31`, `neblua-site-config-v23`, `neblua-finance-v30`, `neblua-product-images-v30`) no se borran ni
  se reinicializan sin respaldo y autorización. Toda migración, aditiva y reversible.
- **Escrituras en Blobs:** siempre con `lib/blobs.mjs` (`leerConEtag` / `actualizar`): escritura condicional, máximo 3
  intentos, y ETag por `list()` solo si la lectura no lo trae (BlobsServer local).
- No confiar en precios, stock ni estados enviados desde el navegador.
- Una prueba local no es una prueba en el sitio publicado. **Nunca probar en el sitio real ni en deploy previews:**
  los Blobs son de todo el sitio.

## Convenciones de código

- Todo en español (Colombia): funciones, variables, comentarios, textos de interfaz y errores.
- Prettier: comillas simples, ancho 120. ESLint sin avisos. JavaScript sin TypeScript.
- Lógica nueva: función pura en `netlify/functions/lib/` (servidor), `js/admin/logica.js` (panel) o un módulo sin DOM
  de la tienda, con tests `node:test`.
- Datos del servidor en pantalla: en el panel con `h()` de `js/admin/dom.js`; en la tienda con
  `createElement`/`textContent`. Nunca `innerHTML` con datos.

## Cumplimiento

- Producto con nicotina, solo para mayores de 18 años. La casilla de edad no reemplaza la verificación al entregar.
- Minimizar datos personales (Ley 1581 de 2012). No publicar direcciones ni documentos de compradores.
- Publicidad prohibida (Ley 1335 y Ley 2354 de 2024); el texto de `/condiciones` lo revisa el abogado antes de vender.
