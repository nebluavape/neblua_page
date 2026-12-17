# NEBLUA VAPE

Tienda web de catálogo con pedidos que se cierran por WhatsApp. HTML/CSS/JS vanilla (ES modules, sin build) + Netlify Functions + Netlify Blobs.

> Producto solo para mayores de 18 años. El sitio aún no está habilitado para ventas reales: ver `docs/PENDIENTES-CLIENTE.md`.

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

**Panel desde el celular:** por `http://<IP>:8888` no se puede iniciar sesión (la cookie es `Secure`). Usa reenvío de puertos por USB de Chrome (`chrome://inspect` → Port forwarding `8888` → `localhost:8888`) o un sitio Netlify de pruebas **separado** del de producción. Paso a paso en `docs/RESUMEN-FASE-1.md` §7.

**Estructura multipágina (Fase 2):** las páginas viven en `paginas/` y comparten `parciales/` (cabecera, pie, edad…). No hay `index.html` en la raíz: `npm run build` las ensambla en `dist/` (`/`, `/catalogo`, `/producto/<slug>`, `/mayoristas`, `/pedido`, `/privacidad` y la 404) y `netlify dev` sirve `dist/`. `npm run dev` reconstruye solo al guardar; si arrancas `npx netlify dev` a mano, corre antes `npm run build`. Los ES modules no funcionan desde `file://`.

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
| `NEBLUA_PEDIDOS_POR_HORA`                               | No              | Pedidos por IP y hora (1–1000; por defecto 8). Los E2E la suben a 1000                                                                                                       |
| `NEBLUA_NOINDEX`                                        | Solo staging    | `true` hace que el build agregue `X-Robots-Tag: noindex, nofollow` a todo el sitio (ADR-030). **Nunca** en producción                                                        |
| `NEBLUA_WHATSAPP_DEFAULT`                               | No              | WhatsApp de la tienda mientras no se guarde uno en **Ajustes** del panel. Solo dígitos (`3XXXXXXXXX` o `573XXXXXXXXX`). Sin número, la tienda oculta los enlaces de WhatsApp |

## Deploy: staging y producción por separado

Hay **dos sitios Netlify independientes**. Cada uno tiene sus propios almacenes Blobs, variables y URL. Nunca se prueba en el sitio de producción ni en sus deploy previews: los Blobs son de **todo el sitio**, así que un preview de producción escribiría en los datos reales.

|               | Staging                                           | Producción                               |
| ------------- | ------------------------------------------------- | ---------------------------------------- |
| Sitio Netlify | `neblua-staging` (creado en la Fase 1.5)          | el definitivo del cliente (pendiente 15) |
| Datos         | de prueba; se pueden borrar                       | reales; respaldar antes de cada deploy   |
| Turnstile     | llaves de prueba de Cloudflare (siempre aprueban) | llaves reales                            |
| WhatsApp      | número de prueba                                  | número de la tienda (Ajustes)            |

El repositorio **no se vincula** (`netlify link`) a ningún sitio: cada comando lleva `--site` explícito, para que un despliegue nunca vaya al sitio equivocado por defecto.

### Staging

1. Sesión de Netlify CLI (una vez por equipo):

```bash
npx netlify login
```

2. Crear el sitio (solo la primera vez) y anotar su _Site ID_:

```bash
npx netlify sites:create --name neblua-staging
```

3. Variables del sitio de staging. Turnstile usa las [llaves de prueba de Cloudflare](https://developers.cloudflare.com/turnstile/troubleshooting/testing/). Las contraseñas y el secreto los define la persona responsable con `env:set`; nunca se escriben en el repositorio ni en el chat.

```bash
npx netlify env:set NEBLUA_TURNSTILE_SITE_KEY 1x00000000000000000000AA --site neblua-staging
```

```bash
npx netlify env:set NEBLUA_TURNSTILE_SECRET 1x0000000000000000000000000000000AA --site neblua-staging --secret --context production
```

Además: `NEBLUA_ADMIN_PASSWORD`, `NEBLUA_SESSION_SECRET`, `NEBLUA_BACKUP_PASSWORD`, `NEBLUA_STAFF_PASSWORD` (con `--secret`), `NEBLUA_WHATSAPP_DEFAULT` (número de prueba) y, para los E2E, `NEBLUA_PEDIDOS_POR_HORA=1000`. Para que staging no se indexe: `NEBLUA_NOINDEX=true` (variable de build; **nunca** en producción, ADR-030).

4. Desplegar. `npm run build` arma `dist/` solo con los archivos públicos (ADR-028). `--prod` publica el sitio **de staging**, y es necesario para que corra la función programada:

```bash
npx netlify deploy --prod --site f7cb49dd-cfe5-4b69-9a64-498cd92d6992
```

Es el Site ID de `neblua-staging`: con el nombre, la CLI actual falla en el build ("Failed retrieving site data… Not Found").

5. Verificar:
   - Logs del cron cada 15 min: `npx netlify logs --site neblua-staging --function expirar-pedidos --since 1h`.
   - Que no aparezca `blobs: lectura sin ETag` en `npx netlify logs --site neblua-staging --since 1h`, lo que confirma que el ETag de producción llega.
   - E2E contra staging. Las contraseñas de staging van en un archivo local ignorado por git (`.env.staging`, mismo formato que `.env`):

```bash
E2E_BASE_URL=https://neblua-staging.netlify.app E2E_TURNSTILE_TOKEN=XXXX.DUMMY.TOKEN.XXXX E2E_ENV_FILE=.env.staging npm run test:e2e
```

El test de expiración con `?ahora=` se omite en remoto: el gancho solo existe en `netlify dev` (ADR-016).

### Producción

- Sitio conectado a GitHub (no usar Netlify Drop: no activa las funciones). Configuración en `netlify.toml`: build `npm install`, publicación `.`, funciones en `netlify/functions`.
- Antes de cada deploy: respaldar los almacenes Blobs y confirmar que se publica en el **sitio correcto** (`--site <sitio de producción>` si se usa la CLI).
- Variables reales: Turnstile real, contraseñas propias, sin `NEBLUA_PEDIDOS_POR_HORA` (defecto 8).
- Los almacenes existentes (`neblua-orders-v25`, `neblua-site-config-v23`, etc.) no se borran ni se reinicializan.
- Solo después de pasar todo en staging y completar la checklist siguiente.

## Checklist de lanzamiento

Hazlo en este orden. **No publiques el enlace de la tienda hasta terminar el paso 4.**

1. **Antes del deploy**, configurar en Netlify `NEBLUA_TURNSTILE_SITE_KEY` y `NEBLUA_TURNSTILE_SECRET` (Cloudflare Turnstile, llaves **reales**, nunca las de prueba de staging). **Sin ellas la tienda rechaza todos los pedidos.** Configurar también el resto de variables de entorno (ver tabla).
   - `NEBLUA_PEDIDOS_POR_HORA`: **no** copiar el 1000 de staging. Dejarla vacía (defecto 8) o con el valor que defina el cliente.
   - **No** definir `NEBLUA_NOINDEX` en producción. Tras el deploy, `curl -I https://<sitio>/` **no** debe traer `X-Robots-Tag` (la tienda debe poder indexarse; solo `/admin.html` lleva `noindex`, ADR-030).
   - Confirmar que el deploy publica **`dist/`** (`publish = "dist"`, `command = "npm run build"`, ADR-028) y, tras el deploy, que `https://<sitio>/CLAUDE.md`, `/docs/` y `/README.md` responden 404.
2. En el panel, **Ajustes**: WhatsApp de la tienda, llaves Nequi/Bre-B y titular, horas de expiración, tope de unidades por pedido.
3. Si hay datos del sitio anterior: migración V25 → v31 (ver abajo), primero en modo prueba.
4. **Cargar el stock real de cada sabor ANTES de publicar el enlace.** Regla del sistema: un sabor sin stock registrado se muestra como **Agotado** y no se puede pedir.
5. **Turnstile real** (con las llaves reales ya configuradas): hacer un pedido normal completando el widget (debe registrarse) y otro **sin** completar el widget (debe rechazarse con "Completa la verificación anti-spam"). Las llaves de prueba de staging aceptan cualquier token, así que esto solo se puede probar en producción.
6. Pedido de prueba de punta a punta: tienda → WhatsApp → "Enviar datos de pago" → "Pago confirmado" → "Enviado" → "Entregado". Luego cancélalo o ajusta el stock.
7. Revisar `docs/PENDIENTES-CLIENTE.md`: ningún pendiente bloqueante abierto.

## Migración de datos V25 → v31

Disponible por la API del panel (`ops` `action:"migrateV25"`; botón en el panel en el checkpoint 1C). **Nunca corre sola**; si no se envía `dryRun:false` explícito, se ejecuta en modo prueba. No borra ni modifica los datos antiguos.

1. Respalda los almacenes de Netlify Blobs del sitio.
2. Inicia sesión en `/admin.html` como `principal`.
3. Ejecuta primero el **modo prueba** (`dryRun`): muestra cuántos pedidos, sabores de inventario y ajustes copiaría, sin escribir nada.
4. Si el resultado es correcto, ejecuta la migración real. Es idempotente: repetirla no duplica pedidos.
5. Revisa pedidos e inventario en el panel. Los JPG antiguos se borran solo después de confirmar este paso (pendiente del cliente 21).

## Documentación

- `CLAUDE.md`: contexto, reglas y estructura para asistentes y desarrolladores.
- `docs/DECISIONES.md`: decisiones de arquitectura (ADR).
- `docs/PENDIENTES-CLIENTE.md`: datos que faltan del cliente.
