# Fase 12 · Tienda y tickets por ubicación

> Estado: cerrada (29-nov-2026) · Depende de: Fase 8 · Plan: §7

## Decisiones de la fase

- **D-12.1** `storefronts/{wid}__{locationId}` público; `publicListings/{wid}__{loc}__{productId}`
  mantenido por servidor (cantidad, foto, precio de vitrina, precio público tachado; sin costos).
- **D-12.2** Ticket = `orders` de Runa + `locationId`: create anónimo validado en reglas, kanban,
  terminales bloqueados.
- **D-12.3** El ticket sugiere la venta, no la genera: al entregar se ofrece registrar venta con sus
  líneas; o se convierte en cotización.
- **D-12.4** Cada ubicación decide si abre su tienda y qué publica.
- **D-12.5** Lecturas públicas en Server Components por Admin SDK (`@/entities/storefront/server`),
  nunca SDK de cliente (FIX-2018).

## Tareas atómicas

- [x] Instalar `@dnd-kit/*` (autorizado en D-10).
- [x] Esquemas + reglas + `test:rules` (anónimo crea ticket válido; no lee otros).
- [x] Sincronización de `publicListings` dentro de las rutas que mueven stock.
- [x] Rutas públicas `/[slug]` (bodega) y `/[slug]/p/[branchSlug]` (punto): catálogo, carrito, ticket,
      confirmación con enlace de seguimiento.
- [x] Kanban de tickets por ubicación; bodega ve todos.
- [x] Diálogo al entregar → venta; acción "convertir a cotización".
- [x] Configuración de tienda por ubicación (abrir/cerrar, WhatsApp, mensaje, qué publicar, precio de vitrina).
- [x] build · lint · format · test · test:rules · commit `feat(fase-12): …`.

## Notas de ejecución (29-nov-2026)

Decisiones menores tomadas al implementar (reversibles; avisar si alguna no va):

- **D-12.6 · Vitrina que se pone al día sola.** `publicListings` la arma el servidor, pero en vez
  de tocar cada ruta que mueve stock, al abrir la tienda se buscan las existencias (`stock` con
  `updatedAt` desde el último armado) y los productos editados, y sólo esos se rehacen. Guardar la
  configuración la rehace entera. Así ninguna ruta de inventario cambia y no se queda vieja.
- **D-12.7 · Lecturas públicas sólo por servidor.** `storefronts` lo lee la gente de la ubicación
  (para configurarla) y `publicListings` no se abre a nadie: las páginas públicas leen ambas con el
  Admin SDK (D-12.5). El seguimiento del ticket también es de servidor: el id largo hace de llave.
- **D-12.8 · Ticket.** `workspaces/{wid}/tickets/{id}`: alta anónima validada en reglas (forma
  exacta, tienda abierta, bodega activa, `createdAt == request.time`, hasta 30 líneas); estados
  nuevo → preparando → listo → entregado | cancelado; los terminales no se mueven. Lo mueve quien
  vende en la ubicación del ticket o el admin de la principal; la principal ve los de todas. El
  precio del ticket es orientativo: la venta se cobra aparte. Folio corto `T-XXXXXX` sale del id.
- **D-12.9 · Ticket → venta o cotización.** Al entregar se ofrece "Entregar y registrar venta":
  abre la venta normal con `?ticket=` y un botón para cargar sus productos (lo que haya aquí, con
  precio de vitrina). La venta queda `origin: ticket` y se liga una sola vez. "A cotización" abre
  una cotización nueva con sus líneas (condición buena) y queda ligada al ticket. Las dos ligas las
  escribe el servidor.
- **D-12.10 · Qué se publica.** Sólo piezas en buen estado o con detalle de esa ubicación. Modo
  "todo lo que hay" (con excepciones) o "sólo lo que yo elija". Precio de vitrina por producto;
  vacío = el público del catálogo, que se muestra tachado si es mayor. Nunca costo ni precio a
  punto. La tienda de un punto pide una dirección única en la bodega (`/{bodega}/p/{dirección}`).
- Tienda pública: búsqueda, tarjetas con foto y existencias, carrito guardado en el navegador
  (`localStorage`, se ajusta a la vitrina del día) y pedido con nombre, teléfono y nota. No se
  cobra en línea. Seguimiento en `/{bodega}/pedido/{id}` con botón de WhatsApp.
- Tablero en `/{slug}/tickets` con `@dnd-kit/core` 6.3.1 (autorizado en D-10): arrastrar entre
  columnas o "Mover a" en el teléfono; entregar y cancelar piden confirmación. Configuración en
  `/{slug}/tienda` (sólo el admin de la ubicación).
- Ruta: `POST /api/storefront`. Índices nuevos: `tickets` (`locationId` + `createdAt`) y `stock`
  (`locationId` + `updatedAt`): requieren `firebase deploy --only firestore:rules,firestore:indexes`.
- Validado en la nube: build, lint (0 warnings), format, test (215) y test:rules (83). La tienda
  pública y el tablero no se probaron con sesión ni datos reales.
