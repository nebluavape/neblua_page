# NEBLUA VAPE

Tienda web de catálogo con pedidos que se cierran por WhatsApp. HTML/CSS/JS vanilla (ES modules, sin build) + Netlify Functions + Netlify Blobs.

> Producto solo para mayores de 18 años. Antes de abrir ventas reales: `docs/OPERACION.md` §D.

## Requisitos

- Node.js 20 o superior (probado con Node 24).
- [Netlify CLI](https://docs.netlify.com/cli/get-started/) para correr las funciones en local:

```bash
npm install -g netlify-cli
```

## Correr en local

1. Instala dependencias:

```bash
npm install
```

2. Crea tu archivo de variables locales a partir del ejemplo y rellénalo con valores de prueba (nunca reales):

```bash
cp .env.example .env
```

3. Inicia el servidor de desarrollo (tienda, panel, funciones y Blobs locales):

```bash
npm run dev
```

4. Abre la URL que muestra la consola (por defecto `http://localhost:8888`). Panel: `/admin.html`, usuario `principal`.

**Panel desde el celular:** por `http://<IP>:8888` no se puede iniciar sesión (la cookie es `Secure`). Usa reenvío de puertos por USB de Chrome (`chrome://inspect` → Port forwarding `8888` → `localhost:8888`).

**Estructura multipágina:** las páginas viven en `paginas/` y comparten `parciales/` (cabecera, pie, edad…). No hay `index.html` en la raíz: `npm run build` las ensambla en `dist/` (`/`, `/catalogo`, `/producto/<slug>`, `/mayoristas`, `/pedido`, `/privacidad`, `/condiciones`, `/informacion-producto` y la 404) y `netlify dev` sirve `dist/`. `npm run dev` reconstruye solo al guardar; si arrancas `npx netlify dev` a mano, corre antes `npm run build`. Los ES modules no funcionan desde `file://`.

## Scripts

| Comando                | Qué hace                                                                                         |
| ---------------------- | ------------------------------------------------------------------------------------------------ |
| `npm run dev`          | Build + vigilancia + `netlify dev` sobre `dist/` (sitio y funciones en local)                    |
| `npm run lint`         | ESLint sobre el código del proyecto                                                              |
| `npm run format`       | Prettier: formatea el código                                                                     |
| `npm run format:check` | Prettier: solo verifica                                                                          |
| `npm test`             | Tests (`node:test`)                                                                              |
| `npm run semilla`      | Con `npm run dev` activo, deja 20 unidades por sabor en los Blobs locales (solo local)           |
| `npm run test:e2e`     | E2E con Playwright (construye y arranca `netlify dev`; antes: `npx playwright install chromium`) |

## Variables de entorno

Definidas en `.env.example`. En producción se configuran en **Netlify > Site configuration > Environment variables**, nunca en git.

| Variable                                                | Obligatoria     | Uso                                                                                                                                                                          |
| ------------------------------------------------------- | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NEBLUA_ADMIN_PASSWORD`                                 | Sí              | Contraseña del usuario `principal` (≥14 caracteres)                                                                                                                          |
| `NEBLUA_SESSION_SECRET`                                 | Sí              | Firma de sesiones (≥32 caracteres aleatorios)                                                                                                                                |
| `NEBLUA_BACKUP_PASSWORD`                                | No              | Usuario `respaldo`                                                                                                                                                           |
| `NEBLUA_STAFF_PASSWORD`                                 | No              | Usuario `encargado`                                                                                                                                                          |
| `NEBLUA_USERS_JSON`                                     | No              | Usuarios adicionales                                                                                                                                                         |
| `NEBLUA_TURNSTILE_SITE_KEY` / `NEBLUA_TURNSTILE_SECRET` | Sí (producción) | Anti-spam Cloudflare Turnstile. Sin el secreto **no se aceptan pedidos**, salvo en `netlify dev`                                                                             |
| `NEBLUA_PEDIDOS_POR_HORA`                               | No              | Pedidos por IP y hora (1–1000; por defecto 8). Solo los E2E locales la suben a 1000                                                                                          |
| `NEBLUA_NOINDEX`                                        | Nunca           | `true` hace que el build agregue `X-Robots-Tag: noindex, nofollow` a todo el sitio (ADR-030). No se usa en producción                                                        |
| `NEBLUA_WHATSAPP_DEFAULT`                               | No              | WhatsApp de la tienda mientras no se guarde uno en **Ajustes** del panel. Solo dígitos (`3XXXXXXXXX` o `573XXXXXXXXX`). Sin número, la tienda oculta los enlaces de WhatsApp |

## Producción

La tienda vive en el Netlify del negocio, conectado a la rama `main` de este repo: cada push a `main` publica. Puesta
en marcha, variables, verificación, prueba punta a punta y pendientes: **`docs/OPERACION.md`**.

- Nunca se prueba en el sitio real ni en sus deploy previews (están apagados): los Blobs son de todo el sitio.
- Los almacenes Blobs no se borran ni se reinicializan sin respaldo.
- Las variables se cargan con `bash scripts/configurar-produccion.sh --site <SITE_ID>`; nunca van en git.

## Documentación

- `docs/OPERACION.md`: poner en marcha, configurar, probar y publicar; pendientes del negocio.
- `docs/DECISIONES.md`: decisiones de arquitectura (ADR).
- `docs/SPEC-CUMPLIMIENTO.md`: base legal de la ficha técnica y las condiciones de compra.
- `DESIGN.md` y `PRODUCT.md`: fuente de verdad visual y de producto.
- `CLAUDE.md`: contexto y reglas para asistentes de código.
