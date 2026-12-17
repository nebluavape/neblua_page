# SPEC — Cumplimiento para abrir ventas

Estado: **aprobado por Heiner el 2026-12-16** (ADR-039). S1 y S2 se programan ya; los datos de la §6 los carga el
cliente en el panel cuando estén. Esto no reemplaza la revisión del abogado (pendiente 13 de `PENDIENTES-CLIENTE.md`).

## 1. Por qué

| Norma                                                        | Qué exige a una tienda como esta                                                                                                                                   | Estado hoy                                                                      |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| Ley 2354 de 2024 (extiende la Ley 1335 de 2009 a vapeadores) | Nada de venta a menores; nada de publicidad, promoción ni patrocinio                                                                                               | Avisos 18+ en todo el sitio. La publicidad no la controla el código (§5)        |
| Resolución SIC 30838 de 2025 (vigente desde el 22-nov-2025)  | Antes de comprar en línea: instrucciones de uso, vida útil, advertencias de seguridad, tipo de batería, potencia, mantenimiento, accesorios y garantía, en español | **Falta.** La ficha solo tiene marca, puffs, descripción, sabores y precio      |
| Órdenes de la SIC a plataformas en línea (diciembre de 2025) | Doble verificación de edad, avisos visibles y bloquear la compra a quien se declare menor. Un botón de "Soy mayor" se consideró insuficiente                       | Aviso de edad y casilla en el checkout. Se deja así por decisión del dueño (§2) |
| Ley 1480 de 2011 (art. 46, 47, 50 y 51) y Ley 2439 de 2024   | Identificar al vendedor; informar el retracto, la reversión del pago, la garantía y el canal de PQR                                                                | **Falta.** `/privacidad` no trata nada de esto                                  |
| Ley 1581 de 2012                                             | Datos mínimos y política de tratamiento                                                                                                                            | Cumple (`/privacidad`). Lo nuevo no debe guardar datos de más (§4)              |

## 2. Secciones

Se hacen en orden: S1 y S2 comparten `site-config.mjs`, así que no van en paralelo. Flujo de trabajo: el vigente en `CLAUDE.md` (agy o director con subagentes).

### S1 — Ficha técnica del producto (Res. 30838)

**Qué:** cada producto, del catálogo normal y de Compra 5+, tiene un objeto opcional `ficha`. La página de producto
lo muestra como lista de definiciones ("Ficha técnica") antes del botón de agregar. Lo que es igual para todos los
desechables (instrucciones de uso, advertencias de seguridad, mantenimiento y desecho de la batería) va en una sola
página, `/informacion-producto`, enlazada desde cada ficha. Así no se copia el mismo texto en cada producto.

- Campos de `ficha` (texto, máximo 200 caracteres cada uno, todos opcionales): `bateria` (tipo y capacidad),
  `potencia`, `vidaUtil`, `recargable` (sí o no), `accesorios`. La garantía es una sola para toda la tienda y vive en
  `/condiciones` (S2); la ficha la enlaza.
- Servidor: `ops.mjs` limpia `ficha` igual que `description` (`clean`); `site-config.mjs` la publica.
- Tienda: `catalogo.js` (`normalize`) la acepta con `text()`; `paginas/producto.js` la pinta con
  `createElement`/`textContent`, nunca con `innerHTML`; estilos en `css/paginas/producto.css`, solo con tokens.
- Panel: cinco campos nuevos en el formulario de `js/admin/vistas/productos.js`, que también entran en el CSV.
- Resumen del panel (`js/admin/configuracion.js`): aviso "N productos publicados sin ficha técnica completa". No
  bloquea la publicación (la regla la decide el cliente, §7).

**Archivos:** `netlify/functions/ops.mjs`, `netlify/functions/site-config.mjs`, `js/tienda/catalogo.js`,
`js/tienda/paginas/producto.js`, `paginas/producto.html`, `css/paginas/producto.css`,
`paginas/informacion-producto.html` (nueva), `css/paginas/legal.css`, `scripts/build.mjs` (ruta nueva),
`js/admin/vistas/productos.js`, `js/admin/configuracion.js`, tests nuevos.

**Criterios de aceptación:**

1. Un producto con `ficha` muestra los campos llenos en `/producto/<slug>` y omite los vacíos. Uno sin `ficha` no
   muestra la sección y no da error.
2. HTML en un campo de la ficha se ve como texto, no se interpreta (test).
3. `/informacion-producto` existe en `dist/`, enlazada desde cada ficha y desde el pie.
4. Precios, sabores, fotos y nombres no cambian (diff limpio en `catalog-defaults.mjs`).
5. Capturas a 1440 y 375 px; JS inicial de producto dentro del presupuesto.

### S2 — Condiciones de compra, retracto y datos del vendedor (Ley 1480)

**Qué:** página nueva `/condiciones` con: quién vende, cómo se forma el pedido (reserva, pago anticipado, confirmación
manual), envío pagado contra entrega, **derecho de retracto** (art. 47), **reversión del pago** (art. 51), garantía
(art. 7 y siguientes) y canal de PQR. Los textos legales los valida el abogado antes de publicarlos: el obrero deja
la estructura con la redacción base que se aprueba aquí.

**Política de devoluciones (lo más cerrada que permite la ley).** Objetivo del dueño: que no se devuelvan productos,
sin quitar derechos que la ley no deja quitar (una cláusula que los quite es ineficaz y la SIC sanciona). Redacción base:

- **Retracto (art. 47):** no aplica a productos abiertos, usados o sin el sello de fábrica, por ser bienes de uso
  personal (art. 47, excepción de bienes de uso personal). Con el producto sellado, sin abrir y en su empaque, el
  cliente puede retractarse dentro de los 5 días hábiles siguientes a la entrega; **el envío de la devolución lo paga
  el cliente** y la tienda revisa el sello antes de devolver el dinero.
- **Revisión al recibir:** el cliente revisa el pedido al recibirlo (referencia, sabor y sello) y reporta cualquier
  diferencia ese mismo día por WhatsApp con foto. Esto ordena los reclamos; no extingue la garantía.
- **Garantía (art. 7 y siguientes):** cubre solo defectos de fábrica (no enciende o no funciona desde el primer uso).
  No cubre daños por mal uso, golpes, agua ni el agotamiento normal de la batería o del líquido. El término lo anuncia
  la tienda (art. 8): **15 días calendario desde la entrega** (decidido el 2026-12-16); si la tienda no anunciara
  ninguno, la ley le pondría un año. Primero se cambia el producto por uno igual; solo si no hay, se
  devuelve el dinero.
- **Reversión del pago (art. 51):** se informa siempre, porque aplica a pagos con instrumentos electrónicos. Causales:
  fraude, operación no solicitada, producto no recibido, o producto que no corresponde al pedido o es defectuoso. El
  cliente la pide dentro de los 5 días hábiles siguientes a enterarse, avisando a la tienda y a su entidad de pago
  (Nequi o el banco de Bre-B), y devuelve el producto si lo recibió.
- **Cómo se reducen las devoluciones de verdad:** ficha técnica completa antes de comprar (S1), confirmación de
  referencia y sabor por WhatsApp antes de despachar, y productos entregados sellados.

- Los datos del vendedor (nombre o razón social, NIT o cédula, dirección comercial, correo de PQR) son datos reales:
  **no van en el repo**. Se agregan a Ajustes (`lib/ajustes.mjs`, sección `vendedor`, solo el rol `principal` los
  edita) y `site-config.mjs` los publica. La página los pinta con `textContent`; si faltan, muestra "Datos del
  vendedor pendientes" y el indicador de configuración del panel lo marca como pendiente para vender.
- Pie: enlace "Condiciones" junto a "Privacidad".
- Checkout: el texto de la casilla de privacidad pasa a "He leído la política de privacidad y las condiciones de
  compra", con los dos enlaces. Sin casilla nueva.

**Archivos:** `paginas/condiciones.html` (nueva), `js/tienda/paginas/condiciones.js` (nueva), `css/paginas/legal.css`,
`scripts/build.mjs`, `parciales/pie.html`, `paginas/pedido.html` (solo el texto de la casilla),
`netlify/functions/lib/ajustes.mjs`, `netlify/functions/site-config.mjs`, `js/admin/vistas/ajustes.js`,
`netlify/functions/lib/estado-config.mjs`, tests nuevos.

**Criterios de aceptación:**

1. `/condiciones` muestra los datos del vendedor que vienen de Ajustes; sin ellos, el aviso de pendiente.
2. El rol `respaldo` o `encargado` no puede editar `vendedor` (test del servidor).
3. Ningún dato real en el repo; los placeholders siguen `CLAUDE.md` (`3000000000`).
4. El contrato `data-prueba` sigue intacto; E2E del pedido en verde.

### Verificación de edad: sin cambios (decisión del 2026-12-16)

Se queda como está: el aviso de edad al entrar y la casilla obligatoria "Declaro ser mayor de 18 años" en el
checkout, que el servidor exige (`adult: true`). No se pide fecha de nacimiento ni se marca la verificación del
documento en el panel. Riesgo aceptado: en diciembre de 2025 la SIC consideró insuficiente la autodeclaración en
otras plataformas en línea (§1).

## 3. Fuera de alcance (lo resuelve el cliente, no el código)

- **Publicidad (Ley 1335, art. 14 y siguientes):** nada de pauta, sorteos, influenciadores ni promoción en redes hasta
  que el abogado lo autorice. Se agrega una nota a `docs/OPERACION.md`.
- **WhatsApp:** no subir productos al catálogo de WhatsApp Business ni cobrar por WhatsApp Pay (la política de
  comercio de Meta prohíbe vender tabaco y vapeadores con esas funciones). Chatear y los enlaces `wa.me` sí se
  permiten. Nota en `docs/OPERACION.md`.
- **Formalización:** registro mercantil, RUT y facturación electrónica, con el contador.
- **Impuesto nuevo a vapeadores (aprobado en diciembre de 2026, pendiente de sanción):** cuando rija, el cliente
  actualiza los precios en el panel. No hay cambio de código.

## 4. Datos personales

Nada de lo nuevo guarda datos del comprador. Los datos del vendedor son del negocio.

## 5. Abogado y posiciones del negocio

Pendiente con el abogado, antes de publicar S2: revisar la redacción de `/condiciones`, en especial que la excepción
de "bienes de uso personal" cubra los vapeadores abiertos y que el término de garantía anunciado sea válido.

Resuelto por el dueño el 2026-12-16 (queda como posición del negocio):

- La venta en línea con entrega a domicilio está permitida tal como funciona la tienda.
- El catálogo con precios en el propio sitio es información del producto, no publicidad.
- Compra 5+ es un combo por cantidad, no una promoción.
- Las referencias con personajes (SNOOPY) son el producto tal como lo vende la marca; se mantienen.
- Todo se vende nuevo y sellado; la política de devoluciones se deja lo más cerrada que permite la ley (S2).
- La reversión del pago se informa en `/condiciones`.
- La edad se verifica solo con la autodeclaración (§2).

## 6. Datos que debe entregar el cliente

- Por referencia: tipo y capacidad de la batería, potencia, recargable o no y accesorios.
- Generales: instrucciones de uso, advertencias de seguridad y cómo desechar la batería (pueden venir del empaque).
- Vendedor: nombre o razón social, NIT o cédula, dirección comercial y correo de PQR. Se cargan en Ajustes, no por
  chat ni en el repo.

## 7. Decisiones

1. La ficha técnica incompleta no bloquea la publicación: el panel avisa en el Resumen.
2. Garantía por defecto de fábrica: 15 días calendario desde la entrega.
3. Registradas en ADR-039.
