# Resumen de la Fase 2 — rediseño de la tienda NEBLUA VAPE

Documento autocontenido para quien retome el proyecto (persona u otra IA) sin haber visto las sesiones. Fecha de cierre en `dev`: 2026-11-12. Estado general y cómo retomar: `docs/ESTADO-PROYECTO.md`.

## 1. Qué cambió

La tienda pasó de una página V30 con anclas a **7 páginas reales** (inicio, catálogo, producto, mayoristas, pedido, privacidad y 404) con un sistema visual propio (`DESIGN.md`), sin frameworks y sin build más allá de ensamblar parciales. El panel privado ganó un Resumen con métricas de ventas calculadas en el servidor por rol.

- **Stack:** HTML, CSS y JS vanilla con ES modules. `scripts/build.mjs` ensambla `paginas/` + `parciales/` en `dist/`. GSAP 3.15.0 autoalojado, usado solo por `js/motion.js`. Netlify Functions y Blobs sin cambios de arquitectura (ADR-001 a 030 siguen vigentes).
- **Diseño:** fondo `--noche-900`, Chakra Petch solo en titulares y precios, DM Sans para el resto, un solo color saturado por escena (el `--glow` del producto), escala sobre 16 px (`DESIGN.md` §2–§5).
- **Movimiento:** un solo momento coreografiado (la entrada del hero) y la rotación de productos del hero; todo con versión reducida (`prefers-reduced-motion`).
- **Vender sin mentir:** precio, stock y "Quedan N" salen del servidor; sin reseñas ni urgencia inventada.

## 2. Tareas y entregas

| Tarea / sección                 | Qué                                                                                   | Quién implementó          | Commit                          |
| ------------------------------- | ------------------------------------------------------------------------------------- | ------------------------- | ------------------------------- |
| Etapa A                         | Dirección de diseño, GSAP autoalojado, prototipos del hero                            | director                  | `9b5432e`                       |
| 001                             | Multipágina, build de parciales, rutas y E2E migrados                                 | `orq.py` (director)       | `63beae7`                       |
| 002                             | Tokens, fuentes autoalojadas, CSS base                                                | subagente Sonnet          | `43b62d1`                       |
| 003                             | Componentes, `js/motion.js`, mapa visual de productos                                 | subagente Opus (2 rondas) | `264f4a4`, `819de68`            |
| 004                             | Cabecera, panel/hoja del carrito, vuelo al carrito, `npm run semilla`                 | subagente Opus (2 rondas) | `63dc9eb`, `512c6e9`            |
| 006 / 007                       | Catálogo con filtros y Flip / página de producto                                      | Sonnet / Opus (1 ronda)   | `3539b36`, `576be9b`            |
| 005 + inicio                    | Hero con rotación y video de neblina, Marcas, Compra 5+, Cómo comprar (ADR-031 a 033) | agy manual + director     | `896a13d` … `bea4335`           |
| Lote 1 (S01, S02, S10)          | Logo oficial, pausa del hero sin mouse (ADR-034), nombre NEBLUA VAPE (ADR-035)        | agy (Argon/Flash)         | `370470a`, `78f6921`, `a17a58e` |
| Lote 2 (S03, S04) = 008 y 010   | Mayoristas con Compra 5+ solo surtida (ADR-036); Privacidad y 404                     | agy (Argon/Flash)         | `83dd834`                       |
| Lote 3 (S05, S06, S11)          | Repaso de Catálogo y Producto; Compra 5+ del inicio sin scroll (ADR-037)              | agy                       | `d8cbcf5`                       |
| Lote 4 (S07) = 009              | `/pedido` de un paso, validación por campo, confirmación con WhatsApp de 56 px        | agy (Argon) + director    | `6cbf5ec`                       |
| Lote 4 (S13, incluye S08) = 011 | Panel: logo, foco visible, pestaña activa a la vista, diseño y Resumen con métricas   | agy (Argon) + director    | `cb5b937`                       |
| Lote 4 (S12)                    | Métricas del Resumen en el servidor, filtradas por rol                                | agy (Argon) + director    | `b5ec848`                       |
| Lote 5 (S09) = cierre           | Fuera `css/tienda.css`; pie, búsqueda y edad en `css/paginas/globales.css`            | director                  | `e4beb0e`                       |
| Cierre                          | Privacidad sin nota interna; audit de Impeccable; rutas sin 301; CLS de Producto      | director                  | `6c5a157` … `3e44c85`           |

## 3. Revisiones y rechazos que importan

- **003:** el vuelo al carrito usaba `Flip.fit` y animaba `top`/`left`/`margin`; se rehizo con `transform`.
- **004:** el panel del carrito dependía de que cargara `motion.js`; ahora funciona sin GSAP (respaldo a 400 ms).
- **S07 (pedido), revisor sin contexto:** aprobado con cambios menores. El director corrigió: carrito vaciado antes de pintar la confirmación, espacios internos medidos como el servidor, envío conectado antes de mostrar el formulario, `data-estado` y enlace de 44 px. El botón de WhatsApp tenía el texto pegado arriba por una regla de la V30 (`#orderWhatsApp { display: block }`).
- **S12 (métricas), revisor de seguridad sin contexto:** la regla por rol se cumple (encargado `{}`, respaldo solo métodos y por vencer). Se aplicó una lista permitida para los pendientes de pago. Comprobado también en la respuesta HTTP real de `/ops` con los 3 roles (E2E en `tests/e2e/roles.spec.js`).
- **Descubierto en el cierre:** el `.env` local no tenía contraseñas de respaldo ni encargado, así que los E2E de esos roles **nunca habían corrido**. Ya corren (se generaron contraseñas de prueba locales).
- **S09:** quitar `tienda.css` reveló que la V30 fijaba `:root { font-size: 17px }`, `[hidden]`, la herencia de fuente de los controles y el color de los enlaces. Lo global pasó a `base.css`; la escala volvió a los 16 px de `DESIGN.md` (todo ~6 % más pequeño que lo que se vio durante la fase). Un nombre de clase (`.pie`) chocó con el hero del inicio; el pie del sitio es `.pie-sitio`.

## 4. Decisiones nuevas (detalle en `docs/DECISIONES.md`)

ADR-031 WhatsApp siempre visible · ADR-032 rotación del hero con video de neblina · ADR-033 sin barrido de humo · ADR-034 la rotación no se detiene con el mouse · ADR-035 logo y nombre NEBLUA VAPE · ADR-036 Compra 5+ solo surtida · ADR-037 Compra 5+ del inicio sin scroll. Además, en el cierre: escala de 16 px y fondo plano según `DESIGN.md` (sin la atmósfera de la V30) y rutas servidas con reescritura 200 (sin 301 a la barra final).

## 5. Métricas (staging `neblua-staging`, 2026-11-12)

Lighthouse 12.8.2 móvil (simulación de 4G lento, Moto G Power), una corrida por página salvo donde se indica:

| Página     | Rendimiento | Accesibilidad | Buenas prácticas | LCP       | CLS   | JS inicial (gzip) |
| ---------- | ----------- | ------------- | ---------------- | --------- | ----- | ----------------- |
| Inicio     | 100         | 100           | 100              | 1,4 s     | 0,002 | 64,6 KB (tope 65) |
| Catálogo   | 100         | 100           | 100              | 1,8 s     | 0,002 | 27,8 KB           |
| Producto   | 100         | 100           | 100              | 1,7 s     | 0     | 26,2 KB           |
| Mayoristas | 98          | 100           | 100              | 2,4–2,5 s | 0,002 | 23,8 KB           |
| Pedido     | 100         | 100           | 100              | 1,4 s     | 0     | 25,2 KB           |
| Privacidad | 100         | 100           | 100              | 1,2 s     | 0,002 | 20,8 KB           |
| 404        | —           | —             | —                | —         | —     | 20,8 KB           |

- Producto tenía CLS 0,332 (rendimiento 83): la ficha y el interruptor Dispositivo/Caja aparecían al llegar el catálogo. Ahora reservan su sitio.
- Mayoristas queda en el límite de LCP: su foto principal llega después del JS y de `site-config`, y compite con 5 fotos de 190–345 KB. La mejora real son fotos de Compra 5+ más livianas (variantes de ~700 px con `srcset`), que tocan los assets y esperan el OK del dueño.
- La 404 no se puede puntuar (Lighthouse no mide respuestas 404); carga lo mismo que Privacidad.
- Tests: 403 `node:test`; E2E locales 145 pasan (13 omitidos a propósito por proyecto); E2E remotos 83 pasan, 0 fallos, 75 omitidos porque `.env.staging` aún no tiene las contraseñas de staging.

## 6. Lo no verificado

- **E2E remotos del panel y de roles:** necesitan las contraseñas de staging en `.env.staging` (git lo ignora). Comando en el README.
- **iPhone con Safari:** pendiente; lista en §7.
- Turnstile real: solo se puede probar en el sitio definitivo con llaves reales (las de staging aprueban siempre).
- El sitio definitivo no tiene variables ni contraseñas; ver `docs/OPERACION.md` cuando exista.
- Textos nuevos (párrafo del hero, Cómo comprar, 404) siguen como borrador que el cliente valida.

## 7. Pruebas en iPhone (Safari), en https://neblua-staging.netlify.app

1. Verificación de edad: aparece al entrar; "Salir" no deja pasar; "Soy mayor de 18" la cierra y no vuelve a salir.
2. Inicio: el hero carga sin saltos, rota solo y el botón de pausa la detiene. Repetir con Ajustes → Accesibilidad → Movimiento → **Reducir movimiento**: todo quieto y legible.
3. Cabecera: menú, búsqueda (escribe "mary", abre un resultado; la X y tocar el fondo la cierran) y el ícono de WhatsApp.
4. Catálogo: filtros por marca y puffs, y entrar a un producto (la foto debe "viajar" a la ficha).
5. Producto: elegir sabor, cambiar cantidad, alternar Dispositivo/Caja y agregar; la barra fija inferior aparece al bajar.
6. Carrito: abrir la hoja, **arrastrarla con el dedo hacia abajo para cerrarla**, y soltarla antes de la mitad (debe volver a su sitio); sumar, restar y vaciar.
7. Mayoristas: agregar 5 de una referencia y comprobar en el carrito "Surtido · Compra 5+".
8. Pedido: campos sin zoom al tocarlos; errores por campo con datos malos; registrar un pedido real de prueba y abrir **"Enviar mi pedido por WhatsApp"** (debe abrir la app con el código).
9. Copiar el código del pedido y pegarlo en Notas.
10. Panel en `/admin.html`: entrar con cada rol y revisar el Resumen y las pestañas deslizables.
11. Girar el teléfono en Inicio y Pedido: sin desbordes horizontales.

## 8. Modo de trabajo y herramientas

- **Inicio y cierre:** flujo manual `orquestador-agy`. Claude planea y escribe un prompt por lote; Heiner lo lanza en agy (Gemini Argon/Flash) y Claude revisa el diff, corre lint, tests, build, E2E y capturas (agy no tiene `node` ni `git`). Insumos en `.orquesta/` (ignorado por git).
- **Tareas 002–007:** director + subagentes Claude (Sonnet para riesgo bajo, Opus para medio y alto), máximo 2 en paralelo, revisión con `agent-skills:code-review-and-quality`.
- **Incidente de agy y `orq.py` (retirado):** agy headless abortaba la sesión con cada comando denegado y no tenía `node`; `orq.py` guardaba el esquema JSON como veredicto cuando la respuesta venía vacía. Detalle en `docs/lecciones.md`.
- **Skills que sirvieron:** `code-review-and-quality` (revisiones), revisores sin contexto (`code-reviewer`, `security-auditor`) para pedido y métricas, Impeccable (detector y audit; sus alertas de "neblina radial" y "paleta cian" son el diseño aprobado), `docs/gsap.md` para quien anima.
