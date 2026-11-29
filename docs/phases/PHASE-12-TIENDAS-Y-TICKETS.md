# Fase 12 · Tienda y tickets por ubicación

> Estado: abierta · Depende de: Fase 8 · Plan: §7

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

- [ ] Instalar `@dnd-kit/*` (autorizado en D-10).
- [ ] Esquemas + reglas + `test:rules` (anónimo crea ticket válido; no lee otros).
- [ ] Sincronización de `publicListings` dentro de las rutas que mueven stock.
- [ ] Rutas públicas `/[slug]` (bodega) y `/[slug]/p/[branchSlug]` (punto): catálogo, carrito, ticket,
      confirmación con enlace de seguimiento.
- [ ] Kanban de tickets por ubicación; bodega ve todos.
- [ ] Diálogo al entregar → venta; acción "convertir a cotización".
- [ ] Configuración de tienda por ubicación (abrir/cerrar, WhatsApp, mensaje, qué publicar, precio de vitrina).
- [ ] build · lint · format · test · test:rules · commit `feat(fase-12): …`.
