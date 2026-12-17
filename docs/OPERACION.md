# Operación — dejar NEBLUA VAPE vendiendo

Guía para pasar de la Fase 2 cerrada en `dev` a una tienda que recibe pedidos reales. Fecha: 2026-11-12. **Nada de esto se ejecuta sin la orden del dueño**: cada push a `main` despliega en producción (`aesthetic-muffin-79a834`, ADR-038).

Orden recomendado: **A** (lo técnico, Heiner) → **B** (lo del negocio, el cliente en el panel) → **C** (prueba punta a punta en el sitio real) → abrir ventas solo con **D** sin bloqueantes.

---

## A. Lo que hace Heiner

### A1. Sitio de producción (decidido, ADR-038)

- **Producción provisional:** `aesthetic-muffin-79a834` (Site ID `fbc637d6-6eae-4123-9a6c-32e3ee377f9e`), en la cuenta de Heiner. Publica `main` de GitHub en cada push. Es la tienda real: **sin** `NEBLUA_NOINDEX` y sin `NEBLUA_PEDIDOS_POR_HORA`.
- **Después:** el repo pasa a la cuenta de GitHub del cliente y la tienda a su propio Netlify, copiando los almacenes v31 (`docs/MUDANZA.md`).
- **`verdant-kelpie-68b274` (V30 del cliente) no se toca.** No hay datos de la V30 que conservar ni migración V25 → v31.

### A2. Variables de entorno: `scripts/configurar-produccion.sh`

Las carga el script, en el contexto **production** del sitio de A1. Heiner escribe los secretos en su terminal, sin eco; nada pasa por el repo, el chat ni los logs.

```bash
bash scripts/configurar-produccion.sh
```

Qué hace, en orden:

1. Comprueba la sesión de Netlify y que el sitio existe, y pide escribir su nombre para confirmar.
2. Pide las contraseñas de `principal`, `respaldo` y `encargado`: dos veces cada una, ≥ 14 caracteres y distintas entre sí.
3. Pide la _site key_ y el _secret_ de Turnstile; en producción rechaza las llaves de prueba (`1x0000…`). Después pregunta, opcional, el WhatsApp por defecto (solo dígitos).
4. Genera `NEBLUA_SESSION_SECRET` (32 bytes hex) sin mostrarlo.
5. Guarda las 5 secretas con `--secret`, y la _site key_ y el WhatsApp como variables normales.
6. Si existen `NEBLUA_NOINDEX` o `NEBLUA_PEDIDOS_POR_HORA` en production, pregunta antes de borrarlas.
7. Borra los valores de su memoria y lista solo los **nombres**.

Para probarlo en otro sitio: `bash scripts/configurar-produccion.sh --site <ID>`. La CLI solo acepta el valor como argumento, así que mientras corre cada `env:set` el valor está en la línea de comandos de ese proceso: corre el script en tu equipo, no en uno compartido. **Las variables se aplican en el siguiente deploy.**

| Variable                    | En producción | Qué valor                                                              |
| --------------------------- | ------------- | ---------------------------------------------------------------------- |
| `NEBLUA_ADMIN_PASSWORD`     | sí (secreta)  | Contraseña del rol `principal`, ≥ 14 caracteres                        |
| `NEBLUA_BACKUP_PASSWORD`    | sí (secreta)  | Contraseña del rol `respaldo`, ≥ 14, distinta                          |
| `NEBLUA_STAFF_PASSWORD`     | sí (secreta)  | Contraseña del rol `encargado`, ≥ 14, distinta                         |
| `NEBLUA_SESSION_SECRET`     | sí (secreta)  | La genera el script; cambiarla cierra las sesiones abiertas del panel  |
| `NEBLUA_TURNSTILE_SECRET`   | sí (secreta)  | Secreto **real** de Turnstile (A3)                                     |
| `NEBLUA_TURNSTILE_SITE_KEY` | sí            | Llave pública **real** de Turnstile (A3)                               |
| `NEBLUA_WHATSAPP_DEFAULT`   | opcional      | `3000000000` o `573000000000`; solo se usa mientras Ajustes esté vacío |
| `NEBLUA_USERS_JSON`         | no            | Solo si hay más personas (a mano en la interfaz de Netlify)            |
| `NEBLUA_PEDIDOS_POR_HORA`   | **no existe** | Vacía = 8 pedidos por IP y hora. Nunca el 1000 de staging              |
| `NEBLUA_NOINDEX`            | **nunca**     | Solo staging (ADR-030)                                                 |

Las contraseñas de los 3 roles se le entregan al cliente por un canal privado (en persona o en un gestor de contraseñas compartido), nunca por el grupo de WhatsApp de la tienda.

### A3. Llaves reales de Turnstile

1. Cloudflare → _Turnstile_ → _Add widget_.
2. Nombre `NEBLUA VAPE`. En _Hostnames_ van el dominio propio (si ya existe) y el `*.netlify.app` del sitio elegido. Modo **Managed**.
3. Copia la _Site Key_ a `NEBLUA_TURNSTILE_SITE_KEY` y la _Secret Key_ a `NEBLUA_TURNSTILE_SECRET`.
4. Si luego llega el dominio propio, agrégalo en _Hostnames_: si falta, el widget falla y la tienda rechaza los pedidos.

Las llaves de prueba de staging (`1x0000…`) aprueban cualquier token: nunca van en producción.

### A4. Deploy de `main` (lo ejecuta Heiner)

Antes, con `dev` en verde (lint, tests, formato, build y E2E): correr A2 contra producción. Después:

```bash
git switch main && git pull --ff-only origin main && git merge --no-ff dev -m "Merge dev: Fase 2 y operación" && git push origin main && git switch dev
```

`aesthetic-muffin` publica solo al recibir el push. El estado del deploy está en _Deploys_ del sitio, o con `npx netlify api listSiteDeploys --data '{"site_id":"fbc637d6-6eae-4123-9a6c-32e3ee377f9e"}'` (estado `ready`).

### A5. Verificar el sitio publicado

```bash
B=https://aesthetic-muffin-79a834.netlify.app; for p in / /catalogo /producto/lost-mary-mo5000 /mayoristas /pedido /privacidad /admin.html /no-existe /CLAUDE.md /docs/ /README.md /css/tienda.css; do printf "%-28s %s\n" "$p" "$(curl -s -o /dev/null -w '%{http_code}' $B$p)"; done
```

```bash
curl -sI https://aesthetic-muffin-79a834.netlify.app/ | grep -i x-robots-tag; curl -sI https://aesthetic-muffin-79a834.netlify.app/admin.html | grep -i x-robots-tag
```

Esperado:

- 200 en las 6 páginas y en `/admin.html`;
- **404** en `/no-existe`, `/CLAUDE.md`, `/docs/`, `/README.md` y `/css/tienda.css`;
- la portada **sin** `x-robots-tag`, y `/admin.html` con `noindex, nofollow`.

Además, en el panel, _Resumen → Configuración para publicar_ debe mostrar las 4 filas en "Configurado": Turnstile, WhatsApp, llaves de pago y stock.

---

## B. Lo que configura el cliente en el panel

Entra a `https://aesthetic-muffin-79a834.netlify.app/admin.html` como `principal`. Todo se guarda en el servidor y queda en _Historial_.

| Pestaña                             | Qué                                                                                                          | Notas                                                                                                   |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| **Ajustes → WhatsApp de la tienda** | Número con indicativo, solo dígitos (`573000000000`)                                                         | A este número llegan los pedidos (`wa.me`). Pendiente 1                                                 |
| **Ajustes → Nequi**                 | Llave y titular                                                                                              | Salen en el mensaje "Enviar datos de pago". Pendiente 2                                                 |
| **Ajustes → Bre-B**                 | Llave o alias y titular                                                                                      | Opcional si no se usará Bre-B. Pendiente 3                                                              |
| **Ajustes → Datos del vendedor**    | Nombre o razón social, NIT o cédula, dirección comercial y correo de PQR                                     | Salen en `/condiciones` (Ley 1480). Sin ellos, el Resumen marca "Falta" (ADR-039)                       |
| **Ajustes → Pedidos**               | Horas para pagar (1–168, defecto 24), máximo de unidades por pedido, aviso de reservas y mensaje de envío    | El mensaje de envío lleva la política de envíos (pendientes 10 y 28)                                    |
| **Ajustes → Plantillas**            | Textos de "Datos de pago" y "Despacho", con sus marcadores (`{numero}`, `{total}`, `{nequi}`…)               | Revisar que se lean bien en WhatsApp. Pendiente 19                                                      |
| **Productos**                       | Referencias, sabores, fotos, descripción, ficha técnica y estado (publicado/agotado) de ambos catálogos      | Pendiente 4. La ficha (batería, potencia, vida útil, recargable, accesorios) la exige la Res. SIC 30838 |
| **Precios**                         | Precio del catálogo normal y de Compra 5+, por referencia                                                    | Nunca copiar precios entre catálogos. Pendiente 5                                                       |
| **Stock**                           | Cantidad real por sabor: "+1", "Fijar" o _Carga masiva_ con CSV `id,sabor,cantidad` (modo "Fijar" o "Sumar") | **Un sabor sin stock registrado sale como Agotado.** Cargarlo antes de publicar el enlace. Pendiente 6  |
| **Gastos**                          | Gastos del mes, para la Rentabilidad del Resumen                                                             | Opcional al inicio                                                                                      |

Al terminar, _Resumen → Configuración para publicar_ no debe mostrar nada en "Falta".

---

## C. Prueba punta a punta en el sitio real

Con todo lo anterior hecho y **antes** de compartir el enlace. Usa un celular real y datos ficticios (nombre "Prueba", celular `3000000000`, dirección de prueba). Los pedidos de prueba no se borran (regla del proyecto): se cancelan y quedan en el historial.

| #   | Prueba                          | Cómo                                                                                               | Resultado esperado                                                                                                                               |
| --- | ------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Pedido normal                   | Agregar 1 producto, completar `/pedido` y el widget de Turnstile, "Registrar mi pedido"            | Código `NV-AAMMDD-XXXXXX`; el botón abre WhatsApp con código, ítems y total, **sin datos personales**; en _Stock_ el sabor baja en 1 (reservado) |
| 2   | Pedido Compra 5+                | En _Mayoristas_, "Agregar 5 al carrito" de una referencia y registrar                              | Una línea "Surtido · Compra 5+ · 5 unidades" con el precio de Compra 5+; el total cuadra con _Precios_                                           |
| 3   | Sin Turnstile (debe rechazarse) | Pedido por API sin token (abajo)                                                                   | `400` con "Completa la verificación anti-spam."; no se crea pedido ni se reserva stock                                                           |
| 4   | Enviar datos de pago            | Panel → _Pedidos_ → pedido 1 → "Enviar datos de pago"                                              | Abre WhatsApp **al celular del cliente** con la plantilla, la llave Nequi/Bre-B y el total                                                       |
| 5   | Pago confirmado                 | "Pago confirmado" eligiendo Nequi o Bre-B                                                          | Estado `pago_confirmado`; aparece en _Resumen_ (ventas y método)                                                                                 |
| 6   | Enviado                         | "Enviado" con transportadora y guía                                                                | Estado `enviado`; el mensaje de despacho lleva la guía                                                                                           |
| 7   | Entregado                       | "Entregado"                                                                                        | Estado `entregado`                                                                                                                               |
| 8   | Cancelar y liberar stock        | Pedido 2 → "Cancelar y liberar stock"                                                              | Estado `cancelado`; en _Stock_ las unidades vuelven                                                                                              |
| 9   | Expiración                      | _Ajustes_: horas = 1. Crear un pedido sin pagarlo y esperar ~75 min (la función corre cada 15 min) | Estado `expirado` y stock devuelto. **Luego volver a 24 h**                                                                                      |
| 10  | Roles                           | Entrar como `respaldo` y como `encargado`                                                          | El respaldo ve pagos y gastos, no reportes; el encargado solo despacho, **sin ningún monto**                                                     |

Prueba 3, desde una terminal (ajusta `id` y `flavor` a una referencia real con stock):

```bash
curl -s -X POST https://aesthetic-muffin-79a834.netlify.app/.netlify/functions/orders -H 'Content-Type: application/json' -H 'Origin: https://aesthetic-muffin-79a834.netlify.app' -d '{"action":"create","customer":{"nombre":"Prueba","celular":"3000000000","ciudad":"Guacarí","direccion":"Calle de prueba 1"},"items":[{"id":"mo","flavor":"Gami","qty":1,"mode":"normal"}],"adult":true,"privacyConsent":true,"website":"","turnstileToken":""}'
```

Si algo falla: no abrir ventas, anotar el paso y el mensaje exacto.

---

## D. Pendientes del cliente que bloquean vender

De `docs/PENDIENTES-CLIENTE.md`. Estado al 2026-11-12:

| #   | Pendiente                                                                   | Dónde                      | Estado                                                                                                                                     |
| --- | --------------------------------------------------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Número de WhatsApp de la tienda                                             | Ajustes                    | **Abierto**                                                                                                                                |
| 2   | Llave Nequi y titular                                                       | Ajustes                    | **Abierto**                                                                                                                                |
| 3   | Llave Bre-B y titular (si se usará)                                         | Ajustes                    | **Abierto**                                                                                                                                |
| 4   | Catálogo final: referencias, sabores y fotos verificadas                    | Productos                  | **Abierto** (el catálogo por defecto trae referencias y fotos de prueba; falta que el cliente las confirme)                                |
| 5   | Precios definitivos de ambos catálogos                                      | Precios                    | **Abierto**                                                                                                                                |
| 6   | Inventario inicial real por sabor                                           | Stock                      | **Abierto**                                                                                                                                |
| 10  | Política de envíos: transportadoras, cobertura y tiempos                    | Ajustes (mensaje de envío) | **Abierto**                                                                                                                                |
| 11  | Política de cambios y devoluciones                                          | Texto del sitio            | **En parte (2026-12-16):** `/condiciones` con retracto solo sellado y garantía de 15 días (ADR-039); falta que el abogado revise el texto  |
| 12  | Proceso real de verificación de edad antes de entregar                      | Operación                  | **Decidido (2026-12-16):** solo autodeclaración en el sitio (ADR-039)                                                                      |
| 13  | Política de datos (Ley 1581) y revisión legal de la venta de vapeadores     | Texto del sitio            | **En parte**: `/privacidad` existe y se quitó la nota interna; falta la revisión legal                                                     |
| 15  | Dominio propio y sitio Netlify definitivo                                   | Netlify                    | **En parte:** producción provisional en `aesthetic-muffin` (ADR-038); falta el dominio propio y el Netlify del cliente (`docs/MUDANZA.md`) |
| 16  | ¿Hay datos en los Blobs del sitio anterior que conservar?                   | Netlify                    | **Resuelto (2026-11-12):** no hay datos de la V30 que conservar                                                                            |
| 20  | Campos del formulario: nombre, celular, ciudad, dirección y barrio opcional | Formulario                 | **Resuelto en el código** (TASK-009); falta el visto bueno del cliente                                                                     |
| 28  | Ciudad de despacho y tiempos (se quitó "desde Medellín…")                   | Texto / Ajustes            | **Abierto**                                                                                                                                |

### Reglas para el negocio fuera del sitio (ADR-039, `docs/SPEC-CUMPLIMIENTO.md` §3)

- **Publicidad:** la Ley 1335 (aplicada a vapeadores por la Ley 2354 de 2024) prohíbe publicidad, promoción y patrocinio. Nada de pauta pagada, sorteos ni influenciadores en redes.
- **WhatsApp:** no subir los productos al catálogo de WhatsApp Business ni cobrar con pagos de WhatsApp. La política de comercio de Meta prohíbe vender vapeadores con esas funciones y puede bloquear la cuenta. Chatear y los enlaces `wa.me` sí se permiten.
- **Formalización:** registro mercantil, RUT y facturación electrónica, con el contador.
- **Impuesto nuevo a vapeadores** (aprobado en diciembre de 2026, pendiente de sanción): cuando rija, actualizar los precios en _Precios_.

Fuera de esta lista, el aviso **URGENTE** de `PENDIENTES-CLIENTE.md` (la V30 publica todo el repositorio) es del sitio del cliente, que no se toca (ADR-038). En `aesthetic-muffin` solo se publica `dist/` (ADR-028), y A5 lo comprueba.
