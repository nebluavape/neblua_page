# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Comprador adulto (mayor de 18) del Valle del Cauca y del resto de Colombia que llega desde Instagram (`@neblua_vape_`) o desde un enlace compartido por WhatsApp, navega **desde el celular**, arma un carrito y cierra la compra por chat con la tienda. Confirmado por el dueño del proyecto (2026-10-30).

Audiencia secundaria: el equipo de la tienda en el panel privado (`principal`, `respaldo`, `encargado`), que opera pedidos, pagos, stock y despacho.

## Product Purpose

Catálogo de vapeadores con carrito y pedido con stock reservado en el servidor; el pago (Nequi o Bre-B, anticipado) y la entrega se coordinan manualmente por WhatsApp. Éxito: que el visitante encuentre su referencia y sabor, entienda el precio (normal o Compra 5+) y llegue a WhatsApp con un código de pedido válido.

## Positioning

Tienda local con trato directo: el pedido existe en el servidor con stock real reservado antes de abrir WhatsApp, y el dueño confirma cada pago a mano. Precio por mayor (Compra 5+) en el mismo carrito.

## Operating Context

- Llegada típica: enlace de Instagram o WhatsApp en un celular de gama media, red móvil.
- Cierre: `wa.me` a la tienda con el código `NV-AAMMDD-XXXXXX`, ítems y total (sin datos personales).
- Pago anticipado verificado por humanos; el envío lo paga el cliente al recibir.

## Capabilities and Constraints

- Dos catálogos independientes con precios distintos: normal y Compra 5+ (mínimo 5 de la misma referencia, solo surtido, máximo 10 por sabor; sabores específicos por WhatsApp).
- Stock real por sabor; sin stock registrado = agotado. Reserva al crear el pedido, expira a las N horas.
- Formulario mínimo: nombre, celular, ciudad, dirección, indicaciones opcionales, edad y privacidad, Turnstile.
- Stack: HTML, CSS y JS vanilla con ES modules, sin frameworks; Netlify Functions + Blobs. Única librería de frontend aprobada para la Fase 2: GSAP.
- Producto con nicotina, solo mayores de 18; revisión legal pendiente antes de abrir ventas.

## Brand Commitments

- Nombre público: **NEBLUA VAPE**. Logo en `assets/marca/logo.webp`.
- Personalidad: azul marino profundo + neón frío; cada producto tiene su color de acento (`accent` en el catálogo).
- Voz: español de Colombia, directo y adulto; nunca lenguaje juvenil ni estética que apele a menores.
- No copiar motivos gráficos de las marcas que se venden (por ejemplo, los hexágonos de Lost Angel).

## Evidence on Hand

- 9 referencias con fotos de póster (con fondo) en `assets/catalogo/` y `assets/compras5/`; originales en `fotos-trabajo/originales/`. Las fotos recortadas sin fondo **aún no existen**.
- No hay reseñas, testimonios, contadores de ventas ni métricas públicas: no se inventan. La única urgencia válida es el stock real.

## Product Principles

1. Vender sin mentir: precio, stock y urgencia salen del servidor.
2. El celular es la pantalla principal; el escritorio es la segunda.
3. Un solo camino de compra: carrito → pedido → WhatsApp.
4. Mínimos datos personales (Ley 1581 de 2012).
5. Adulto y sobrio frente al producto: nada que apele a menores.

## Accessibility & Inclusion

WCAG 2.2 AA: contraste, foco visible, áreas táctiles ≥ 44 px, `prefers-reduced-motion` respetado en toda animación.
