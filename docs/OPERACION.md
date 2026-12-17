# Operación — NEBLUA VAPE

Cómo poner en marcha la tienda, configurarla y probarla, y qué falta para abrir ventas. Es el punto de partida para
retomar el proyecto. Actualizado: 2026-12-16 (ADR-040).

## 0. Dónde vive todo

| Pieza          | Dónde                                                                                                                |
| -------------- | -------------------------------------------------------------------------------------------------------------------- |
| Código         | GitHub `nebluavape/neblua_page` (privado). Ramas `main` (producción) y `dev` (trabajo)                               |
| Tienda         | Netlify del negocio, conectado a `main`: cada push a `main` publica. Site ID: `9900c104-c58b-4855-aa60-e99915c56788` |
| Datos          | Netlify Blobs del mismo sitio (pedidos, stock, ajustes, catálogo, gastos, fotos, auditoría)                          |
| Antispam       | Cloudflare Turnstile del negocio                                                                                     |
| Pruebas        | Solo en local (`npm run dev`, `npm test`, `npm run test:e2e`). No hay sitio de staging                               |
| Acceso técnico | Heiner es colaborador del repo. Netlify es plan gratis: solo entra el dueño de la cuenta                             |

**Pushes como `nebluavape`:** el plan gratis de Netlify solo despliega pushes de un contribuidor en repos privados.
Todo push a GitHub se hace con la cuenta `nebluavape` (token de acceso con permiso de _Contents_ sobre
`neblua_page`); un push desde otra cuenta falla con "Deploys failed for an unrecognized Git contributor".

**Nunca se prueba en el sitio real ni en sus deploy previews:** los Blobs son de todo el sitio, y un preview
escribiría en los pedidos reales. Por eso los previews están apagados (A1).

## A. Poner en marcha el sitio (una sola vez)

### A1. Sitio en Netlify (lo hace el dueño de la cuenta)

1. _Add new project → Import an existing project → GitHub →_ `nebluavape/neblua_page`, rama **`main`**. El resto
   lo toma de `netlify.toml`: build `npm run build`, publica `dist`, funciones en `netlify/functions`.
2. _Site configuration → Build & deploy_: **Deploy Previews: None** y **Branch deploys: None**.
3. **Nunca** subir el sitio arrastrando una carpeta (_Deploy manually_ / Netlify Drop): así no se publican las
   funciones y la tienda no puede crear pedidos ni abrir el panel. Siempre desde GitHub (paso 1).

El primer deploy muestra la tienda, pero rechaza pedidos (503) y el panel no deja entrar hasta cargar las variables.
Mientras se configura, el sitio puede quedar protegido (_Site configuration → Access & security → Visitor access_);
se abre al público solo después de la prueba punta a punta (C).

### A2. Turnstile

1. Cloudflare → _Turnstile → Add widget_. Nombre `NEBLUA VAPE`, modo **Managed**.
2. _Hostnames_: el `*.netlify.app` del sitio y, cuando exista, el dominio propio (`dominio.com` y `www.dominio.com`).
   Si falta un hostname, el widget falla y la tienda rechaza los pedidos.
3. La _Site Key_ y la _Secret Key_ se escriben en el script de A3, nunca en el chat ni en el repo.

### A3. Variables

**Desde la web (plan gratis, lo hace el dueño de la cuenta):** _Site configuration → Environment variables → Add a
variable_, una por una según la tabla de abajo. En las secretas, marcar _Contains secret values_. El secreto de
sesión se genera en cualquier terminal con Node y se pega sin guardarlo en ningún archivo:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Después: _Deploys → Trigger deploy → Deploy site_.

**Con el script (alternativa):** quien tenga la sesión de la CLI de Netlify con la cuenta del negocio. Los secretos se
escriben en la terminal, sin eco.

```bash
npx netlify login
```

```bash
bash scripts/configurar-produccion.sh --site 9900c104-c58b-4855-aa60-e99915c56788
```

El script confirma el nombre del sitio, pide las contraseñas de `principal`, `respaldo` y `encargado` (≥ 14
caracteres, distintas), las llaves de Turnstile (rechaza las de prueba) y, opcional, el WhatsApp por defecto. Genera
`NEBLUA_SESSION_SECRET`, lo guarda todo en el contexto _production_ y al final lista solo los nombres. **Las
variables se aplican en el siguiente deploy** (_Deploys → Trigger deploy_).

| Variable                    | Valor                                                                 |
| --------------------------- | --------------------------------------------------------------------- |
| `NEBLUA_ADMIN_PASSWORD`     | Contraseña de `principal` (secreta)                                   |
| `NEBLUA_BACKUP_PASSWORD`    | Contraseña de `respaldo` (secreta)                                    |
| `NEBLUA_STAFF_PASSWORD`     | Contraseña de `encargado` (secreta)                                   |
| `NEBLUA_SESSION_SECRET`     | La genera el script; cambiarla cierra las sesiones del panel          |
| `NEBLUA_TURNSTILE_SECRET`   | Secreto real de Turnstile (secreta)                                   |
| `NEBLUA_TURNSTILE_SITE_KEY` | Llave pública real de Turnstile                                       |
| `NEBLUA_WHATSAPP_DEFAULT`   | Opcional: `3000000000` o `573000000000`, mientras Ajustes esté vacío  |
| `NEBLUA_USERS_JSON`         | Solo si hay más personas (a mano en Netlify)                          |
| `NEBLUA_PEDIDOS_POR_HORA`   | **No se define** en producción (defecto 8 por IP y hora)              |
| `NEBLUA_NOINDEX`            | **Nunca** en producción: los buscadores dejarían de indexar la tienda |

Las contraseñas se entregan por un canal privado (en persona o con un gestor de contraseñas), nunca por el grupo de
WhatsApp de la tienda.

### A4. Verificar el sitio publicado

```bash
B=https://nebluavape.netlify.app; for p in / /catalogo /producto/lost-mary-mo5000 /mayoristas /pedido /privacidad /condiciones /informacion-producto /admin.html /no-existe /CLAUDE.md /docs/ /README.md; do printf "%-24s %s\n" "$p" "$(curl -s -o /dev/null -w '%{http_code}' $B$p)"; done
```

```bash
curl -sI https://nebluavape.netlify.app/ | grep -i x-robots-tag; curl -sI https://nebluavape.netlify.app/admin.html | grep -i x-robots-tag
```

Esperado: 200 en las páginas y en `/admin.html`; **404** en `/no-existe`, `/CLAUDE.md`, `/docs/` y `/README.md`; la
portada sin `x-robots-tag` y `/admin.html` con `noindex, nofollow`.

## B. Lo que configura el negocio en el panel

Entra a `https://nebluavape.netlify.app/admin.html` como `principal`. Todo queda en _Historial_.

| Pestaña                         | Qué                                                                                      | Notas                                                    |
| ------------------------------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Ajustes → WhatsApp de la tienda | Número con indicativo, solo dígitos                                                      | A este número llegan los pedidos (`wa.me`)               |
| Ajustes → Nequi / Bre-B         | Llave y titular                                                                          | Salen en "Enviar datos de pago". Bre-B es opcional       |
| Ajustes → Datos del vendedor    | Nombre o razón social, NIT o cédula, dirección comercial y correo de PQR                 | Salen en `/condiciones` (Ley 1480, ADR-039)              |
| Ajustes → Pedidos               | Horas para pagar (defecto 24), máximo de unidades, aviso de reservas y mensaje de envío  | El mensaje de envío lleva la política de envíos          |
| Ajustes → Plantillas            | Textos de "Datos de pago" y "Despacho" con sus marcadores (`{numero}`, `{total}`…)       | Revisar que se lean bien en WhatsApp                     |
| Productos                       | Referencias, sabores, fotos, descripción, **ficha técnica** y estado, en ambos catálogos | La ficha la exige la Res. SIC 30838. Catálogos separados |
| Precios                         | Catálogo normal y Compra 5+, por referencia                                              | Nunca copiar precios entre catálogos                     |
| Stock                           | Cantidad real por sabor: "+1", "Fijar" o carga masiva CSV `id,sabor,cantidad`            | **Un sabor sin stock registrado sale como Agotado**      |
| Gastos                          | Gastos del mes                                                                           | Opcional al inicio                                       |

Al terminar, _Resumen → Configuración para publicar_ no debe mostrar nada en "Falta".

## C. Prueba punta a punta en el sitio real

Antes de compartir el enlace, con un celular real y datos ficticios (nombre "Prueba", celular `3000000000`). Los
pedidos de prueba no se borran: se cancelan y quedan en el historial.

| #   | Prueba                   | Cómo                                                                       | Resultado esperado                                                                                       |
| --- | ------------------------ | -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| 1   | Pedido normal            | Agregar 1 producto, completar `/pedido` y el widget, "Registrar mi pedido" | Código `NV-AAMMDD-XXXXXX`; WhatsApp con código, ítems y total, **sin datos personales**; stock reservado |
| 2   | Pedido Compra 5+         | En _Mayoristas_, "Agregar 5 al carrito" y registrar                        | Línea de surtido con el precio de Compra 5+                                                              |
| 3   | Sin Turnstile            | Pedido por API sin token (abajo)                                           | `400` "Completa la verificación anti-spam."; no se crea pedido                                           |
| 4   | Enviar datos de pago     | Panel → _Pedidos_ → pedido 1 → "Enviar datos de pago"                      | WhatsApp al celular del cliente con la plantilla, la llave y el total                                    |
| 5   | Pago confirmado          | "Pago confirmado" con Nequi o Bre-B                                        | Estado `pago_confirmado`; aparece en _Resumen_                                                           |
| 6   | Enviado                  | "Enviado" con transportadora y guía                                        | Estado `enviado`; el mensaje lleva la guía                                                               |
| 7   | Entregado                | "Entregado"                                                                | Estado `entregado`                                                                                       |
| 8   | Cancelar y liberar stock | Pedido 2 → "Cancelar y liberar stock"                                      | Estado `cancelado`; las unidades vuelven                                                                 |
| 9   | Expiración               | _Ajustes_: horas = 1; crear un pedido sin pagar y esperar ~75 min          | Estado `expirado` y stock devuelto. **Luego volver a 24 h**                                              |
| 10  | Roles                    | Entrar como `respaldo` y `encargado`                                       | Respaldo: pagos y gastos, sin reportes. Encargado: solo despacho, **sin montos**                         |

Prueba 3 (ajusta `id` y `flavor` a una referencia con stock):

```bash
curl -s -X POST https://nebluavape.netlify.app/.netlify/functions/orders -H 'Content-Type: application/json' -H 'Origin: https://nebluavape.netlify.app' -d '{"action":"create","customer":{"nombre":"Prueba","celular":"3000000000","ciudad":"Guacarí","direccion":"Calle de prueba 1"},"items":[{"id":"mo","flavor":"Gami","qty":1,"mode":"normal"}],"adult":true,"privacyConsent":true,"website":"","turnstileToken":""}'
```

## D. Pendientes del negocio

Mientras no se resuelvan, el sistema usa valores editables desde el panel (ADR-012). **No abrir ventas con
pendientes que bloquean.**

| Pendiente                                                                        | Dónde             | Bloquea |
| -------------------------------------------------------------------------------- | ----------------- | ------- |
| WhatsApp de la tienda                                                            | Ajustes           | Sí      |
| Llave Nequi y titular (y Bre-B, si se usará)                                     | Ajustes           | Sí      |
| Datos del vendedor (nombre, NIT o cédula, dirección, correo de PQR)              | Ajustes           | Sí      |
| Catálogo final: referencias, sabores, fotos y ficha técnica de cada una          | Productos         | Sí      |
| Precios definitivos de ambos catálogos                                           | Precios           | Sí      |
| Inventario inicial real por sabor                                                | Stock             | Sí      |
| Política de envíos: ciudad de despacho, transportadoras, cobertura y tiempos     | Ajustes (mensaje) | Sí      |
| Revisión del abogado del texto de `/condiciones` (ADR-039)                       | Texto del sitio   | Sí      |
| Dominio propio (opcional: la tienda funciona en `*.netlify.app`)                 | Netlify           | No      |
| Ratificar Compra 5+: mínimo 5 por referencia, solo surtido, máximo 10 por sabor  | Código (regla)    | No      |
| Horas de expiración, tope de unidades y aviso de reservas (defectos 24, 30 y 50) | Ajustes           | No      |
| Plantillas de WhatsApp y textos del panel                                        | Ajustes           | No      |
| Instagram y horarios de atención                                                 | Texto del sitio   | No      |
| ¿`respaldo` debe ver reportes? Hoy no (ADR-027)                                  | Código (permiso)  | No      |

## E. Reglas del negocio fuera del sitio (ADR-039)

- **Publicidad:** la Ley 1335 (aplicada a vapeadores por la Ley 2354 de 2024) prohíbe publicidad, promoción y
  patrocinio. Nada de pauta pagada, sorteos ni influenciadores en redes.
- **WhatsApp:** no subir los productos al catálogo de WhatsApp Business ni cobrar con pagos de WhatsApp. La política
  de comercio de Meta lo prohíbe para vapeadores y puede bloquear la cuenta. Chatear y los enlaces `wa.me` sí.
- **Formalización:** registro mercantil, RUT y facturación electrónica, con el contador.
- **Impuesto nuevo a vapeadores** (aprobado en diciembre de 2026, pendiente de sanción): cuando rija, actualizar los
  precios en _Precios_.

## F. Cómo se publica un cambio

1. Se trabaja en `dev`: `npm run lint`, `npm test`, `npm run format:check` y, si toca flujos, `npm run test:e2e`.
2. Con todo en verde y la orden del dueño, se pasa `dev` a `main`. El push a `main` publica la tienda.

```bash
git switch main && git pull --ff-only origin main && git merge --no-ff dev && git push origin main && git switch dev
```

3. Se verifica con A4 y, si el cambio toca pedidos, con las pruebas 1 y 3 de C.
