# Mudanza a la cuenta del cliente

Plan para pasar NEBLUA VAPE de la producción provisional (`aesthetic-muffin-79a834`, cuenta de Heiner, ADR-038) al GitHub y al Netlify del cliente. **Solo documento: nada de esto se ha ejecutado.** Fecha: 2026-11-12.

**Regla de oro:** el sitio nuevo **no se configura ni se usa** (sin Ajustes, sin stock, sin pedidos de prueba) hasta copiar los datos. El importador nunca sobrescribe: si el sitio nuevo ya tiene `ajustes` o `inventario`, los de la tienda real se omitirían.

## 0. Antes de empezar

- [ ] El cliente tiene cuenta de GitHub, cuenta de Netlify, cuenta de Cloudflare y el dominio propio.
- [ ] `dev` y `main` están en verde y `main` es lo que corre en `aesthetic-muffin`.
- [ ] Se acuerda una **ventana de cambio** (idealmente de noche): mientras dura, nadie usa el panel viejo y no se atienden pedidos nuevos.

## 1. Transferir el repositorio en GitHub

1. Heiner: GitHub → `Heiner1905/Neblua_Vape` → _Settings_ → _Danger Zone_ → **Transfer ownership** → cuenta del cliente. El repo sigue privado.
2. El cliente acepta la transferencia (le llega por correo).
3. El cliente agrega a Heiner como colaborador: _Settings_ → _Collaborators_ → _Add people_ → rol **Maintain** (o **Write**).
4. Heiner apunta su copia local al repo nuevo (GitHub redirige la URL vieja, pero mejor dejarla explícita):

```bash
git remote set-url origin https://github.com/<CUENTA_CLIENTE>/Neblua_Vape.git && git fetch origin
```

Al transferir, `aesthetic-muffin` puede perder su conexión con GitHub y dejar de desplegar. Es aceptable: desde aquí `main` no cambia hasta terminar la mudanza.

## 2. Crear el sitio Netlify del cliente

1. El cliente, en Netlify: _Add new project_ → _Import an existing project_ → GitHub → `Neblua_Vape` → rama **`main`**. La configuración sale de `netlify.toml` (build `npm run build`, publica `dist`, funciones en `netlify/functions`).
2. _Site configuration → Build & deploy_: **Deploy Previews → None** y **Branch deploys → None**. Los previews comparten los Blobs del sitio (README).
3. El cliente invita a Heiner a su equipo de Netlify (o corre él mismo el paso siguiente) y anota el **Site ID** (_Site configuration → General_).
4. El primer deploy puede quedar sin variables: la tienda se ve, pero no recibe pedidos (503) y el panel no deja entrar. Es lo esperado.

## 3. Turnstile del cliente

Con la cuenta de Cloudflare del cliente: _Turnstile → Add widget_, modo **Managed**, hostnames: el dominio (`dominio.com` y `www.dominio.com`) y el `*.netlify.app` del sitio nuevo. Las llaves de la cuenta de Heiner no se reutilizan.

## 4. Variables del sitio nuevo

Con el mismo script, cambiando el Site ID. Quien lo corra escribe los secretos en su terminal; las contraseñas pueden ser nuevas:

```bash
bash scripts/configurar-produccion.sh --site <SITE_ID_NUEVO>
```

El script rechaza las llaves de prueba de Turnstile en cualquier sitio que no sea `neblua-staging`. Después, un deploy del sitio nuevo (_Deploys → Trigger deploy_) para que las variables se apliquen.

## 5. Copiar los datos (en la ventana de cambio)

Almacenes que viajan (`scripts/blobs-comun.mjs`): `neblua-pedidos-v31`, `neblua-inventario-v31`, `neblua-ajustes-v31`, `neblua-auditoria-v31`, `neblua-site-config-v23` (catálogo y precios), `neblua-finance-v30` (gastos) y `neblua-product-images-v30` (fotos subidas desde el panel). No viajan el límite de pedidos ni los intentos de login, que son temporales.

La carpeta va **fuera del repo** (el script lo exige), porque lleva datos personales de los pedidos.

```bash
node scripts/exportar-blobs.mjs --site fbc637d6-6eae-4123-9a6c-32e3ee377f9e --dir ~/neblua-mudanza
```

```bash
node scripts/exportar-blobs.mjs --site fbc637d6-6eae-4123-9a6c-32e3ee377f9e --dir ~/neblua-mudanza --ejecutar
```

```bash
node scripts/importar-blobs.mjs --site <SITE_ID_NUEVO> --dir ~/neblua-mudanza
```

```bash
node scripts/importar-blobs.mjs --site <SITE_ID_NUEVO> --dir ~/neblua-mudanza --ejecutar
```

- El primero y el tercero son pruebas: solo cuentan. El tercero debe decir **"ya existen 0"** en todos los almacenes; si no, el sitio nuevo ya tiene datos (regla de oro) y hay que parar.
- La importación pide escribir el nombre del sitio destino. Al final compara, por almacén, "antes + escritas = después" (✓).
- Se niega a importar en `aesthetic-muffin` y en el mismo sitio de origen. Nunca sobrescribe.
- Rendimiento medido en staging: 139 claves en ~80 s.
- Probado el 2026-11-12 entre `neblua-staging` y una carpeta local: exportación completa (139 de 139 claves, JSON válido), importación con una clave de prueba (102 + 1 = 103), segunda importación sin escrituras. La clave de prueba se borró después.

Después de importar, entrar al panel nuevo como `principal` y comparar con el viejo: número de pedidos por estado, stock de 3 sabores, Ajustes (WhatsApp, Nequi, Bre-B) y una foto subida. Luego borrar la carpeta `~/neblua-mudanza`, o guardarla cifrada.

## 6. Dominio

1. Netlify del cliente → _Domain management_ → _Add a domain_ → el dominio propio, y seguir sus instrucciones de DNS (o pasar los DNS a Netlify).
2. Esperar el HTTPS automático.
3. Correr la verificación de `docs/OPERACION.md` §A5 contra el dominio nuevo.
4. Hacer la prueba punta a punta §C, con un pedido real con token y el cliente presente.

## 7. Qué hacer con `aesthetic-muffin` después

1. **Desconectarlo de `main`:** _Site configuration → Build & deploy → Repository → Unlink_. Así un push al repo del cliente ya no lo despliega.
2. **Redirigir todo al dominio nuevo** con un deploy que solo tenga un `_redirects`. Sin funciones: los pedidos dejan de poder crearse allí.

```bash
mkdir -p /tmp/neblua-redireccion && printf '/*  https://<DOMINIO_NUEVO>/:splat  301!\n' > /tmp/neblua-redireccion/_redirects && npx netlify deploy --prod --site fbc637d6-6eae-4123-9a6c-32e3ee377f9e --dir /tmp/neblua-redireccion --no-build
```

3. Quitar las contraseñas y los secretos de `aesthetic-muffin` en _Environment variables_, porque ya no se usan.
4. **No borrar sus Blobs** durante unos meses: son el respaldo de la mudanza. Los registros no se borran (CLAUDE.md).

## 8. Al terminar, en el repo

- Cambiar `PRODUCCION` en `scripts/configurar-produccion.sh` y en `scripts/blobs-comun.mjs` al Site ID nuevo.
- ADR nuevo que cierre ADR-038 y actualización de `docs/ESTADO-PROYECTO.md` y `docs/OPERACION.md`: sitio, dominio y quién tiene acceso a qué.
