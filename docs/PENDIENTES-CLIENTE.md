# Pendientes del cliente

Datos y decisiones que debe confirmar el dueño de NEBLUA TIENDA. Mientras no se confirmen, el sistema usa placeholders editables desde **Ajustes** o **Productos** del panel (ADR-012). **No abrir ventas reales con pendientes marcados como bloqueantes.**

> **URGENTE — el sitio de producción actual publica todo el repositorio.** La V30 (rama `main`) tiene `publish = "."` en `netlify.toml`.
> Cualquiera puede descargar desde la web la documentación interna (`CLAUDE.md`, guías, checklist, `INTEGRIDAD_ARCHIVOS_SHA256.txt`), los JSON del catálogo por defecto y el código fuente de las funciones del servidor (no las contraseñas: esas viven en Netlify).
> Se corrige al lanzar la v31 (ADR-028: solo se publica `dist/`); mientras tanto, el dueño del sitio puede decidir adelantar solo ese cambio. Sin verificar contra el sitio en vivo (no se toca producción).

| #   | Pendiente                                                                                                                                                  | Dónde se configura        | Bloquea ventas         |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- | ---------------------- |
| 1   | Número de WhatsApp de la tienda (confirmar)                                                                                                                | Ajustes                   | Sí                     |
| 2   | Llave Nequi y nombre del titular                                                                                                                           | Ajustes                   | Sí                     |
| 3   | Llave o alias Bre-B y titular                                                                                                                              | Ajustes                   | Sí (si se usará Bre-B) |
| 4   | Catálogo final: referencias, sabores y fotos verificadas                                                                                                   | Productos                 | Sí                     |
| 5   | Precios definitivos del catálogo normal y de Compra 5+                                                                                                     | Productos                 | Sí                     |
| 6   | Inventario inicial real por sabor                                                                                                                          | Inventario                | Sí                     |
| 7   | Regla de Compra 5+: ¿5 por referencia o mezclando referencias?                                                                                             | Código (regla)            | No                     |
| 8   | ¿Se mantiene el máximo de 10 unidades por sabor?                                                                                                           | Código (regla)            | No                     |
| 9   | Horas para que un pedido sin pago expire (defecto 24)                                                                                                      | Ajustes                   | No                     |
| 10  | Política de envíos: transportadoras, cobertura, tiempos                                                                                                    | Ajustes (mensaje)         | Sí                     |
| 11  | Política de cambios y devoluciones                                                                                                                         | Texto del sitio           | Sí                     |
| 12  | Proceso real de verificación de edad antes de entregar                                                                                                     | Operación                 | Sí                     |
| 13  | Política de tratamiento de datos (Ley 1581) y revisión legal de venta de vapeadores                                                                        | Texto del sitio           | Sí                     |
| 14  | ¿Se pedirá cédula? (hoy no)                                                                                                                                | Formulario                | No                     |
| 15  | Dominio propio y sitio Netlify definitivo (¿`verdant-kelpie-68b274`?)                                                                                      | Netlify                   | Sí                     |
| 16  | ¿Hay datos de producción en Blobs del sitio anterior que conservar?                                                                                        | Netlify                   | Sí                     |
| 17  | Instagram y horarios de atención (confirmar)                                                                                                               | Texto del sitio           | No                     |
| 18  | Qué era el campo `physical` del catálogo antiguo (en la V30: precio web − $5.000 en todas las referencias, nunca mostrado; ¿precio en tienda física?)      | —                         | No                     |
| 19  | Plantillas de mensajes de WhatsApp (pago, despacho)                                                                                                        | Ajustes                   | No                     |
| 20  | Confirmar campos del formulario: nombre, celular, ciudad, dirección y "Barrio / indicaciones" (opcional)                                                   | Formulario                | Sí                     |
| 21  | Borrar los JPG antiguos de `assets/catalogo/` **después** de confirmar la migración V25 → v31 en producción                                                | Repositorio               | No                     |
| 22  | Tope de unidades por pedido y umbral de aviso de reservas (defectos 30 y 50)                                                                               | Ajustes                   | No                     |
| 23  | ¿`respaldo` debe ver reportes? Hoy no los ve (solo pagos y gastos, ADR-027); habilitarlo es un cambio pequeño                                              | Código (permiso)          | No                     |
| 24  | Aprobar los textos del panel y de las plantillas por defecto (datos de pago, despacho)                                                                     | Ajustes                   | No                     |
| 25  | Crear un sitio Netlify de **pruebas** separado del de producción (los Blobs son de todo el sitio)                                                          | Netlify                   | Sí                     |
| 26  | **Resuelto el 2026-11-10:** logo oficial recibido y aplicado; nombre público NEBLUA VAPE (ADR-035). Falta revisar el estilo del logo con la revisión legal | Diseño / Repositorio      | No                     |
| 27  | Validar en staging los textos nuevos de la Fase 2: párrafo del hero, "Cómo comprar" (3 pasos) y página 404                                                 | Texto del sitio           | No                     |
| 28  | Confirmar la ciudad de despacho y los tiempos (se quitó la nota "desde Medellín, mismo día antes de las 4:00 p. m." porque contradecía Guacarí)            | Texto del sitio / Ajustes | Sí                     |
