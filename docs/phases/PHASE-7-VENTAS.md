# Fase 7 · Ventas rápida y normal

> Estado: cerrada (29-nov-2026) · Depende de: Fase 6 · Plan: §4.6

## Por qué

Vender desde la bodega o desde un punto, registrando quién vendió y a cuánto, y descontando stock.

## Decisiones de la fase

- **D-7.1** Una sola colección `sales` con `origin: quick | normal | quotation | ticket`.
- **D-7.2** Precio de referencia: `directPrice` en `main`; en un punto, su precio de vitrina o el
  precio a punto + margen sugerido.
- **D-7.3** Venta rápida = cajón de Runa (`vaul`): Cobrado, Paga con (no se guarda), aviso bajo costo /
  bajo precio a punto. Avisa y no bloquea.
- **D-7.4** `soldBy`/`soldByName` congelado; `locationId` de la ubicación activa.
- **D-7.5** En consignación, la venta genera el cargo al punto por el precio a punto de la pieza.
  Para piezas por cantidad se consume la asignación más antigua primero (FIFO).
- **D-7.6** Cancelar venta = movimiento inverso + ajuste en cuenta; nunca borrar.

## Tareas atómicas

- [x] Esquema `sales` (centavos) + reglas (lectura por ubicación, `write: false`).
- [x] `POST /api/sales` y `POST /api/sales/{id}/cancel` transaccionales.
- [x] `features/quick-sale`: botón flotante, carrito con escáner, cliente opcional.
- [x] `features/sales`: venta normal con cliente, varias líneas, pago parcial y método.
- [x] Lista de ventas por ubicación, filtros por vendedor y fecha.
- [x] Nota de venta (PDF simple) y enlace `wa.me` para mandarla.
- [x] Pruebas: FIFO de consignación; vendedor de "Tía" no vende stock de "Papás"; sin stock → 409.
- [x] build · lint · format · test · test:rules · commit `feat(fase-7): …`.

## Notas de ejecución (29-nov-2026)

Decisiones menores tomadas al implementar (reversibles; avisar si alguna no va):

- **D-7.7 · Cancela el admin.** Venden admin y ventas de la ubicación activa; cancelar (con
  motivo obligatorio) es del admin de esa ubicación o del admin de la principal. Abonar al saldo:
  quien vende ahí. Cancelar devuelve piezas a la ubicación de la venta, su costo a las mismas
  capas, lo vendido de cada asignación y revierte la consignación con un ajuste.
- **D-7.8 · Costo de lo vendido aparte.** La venta no lleva costos (la lee ventas); el costo FIFO
  de capas o de la serie va en `saleCosts/{saleId}` (sólo admin de la principal) para la Fase 10.
  Si la caja todavía no se prorratea, queda `pending: true` (costo provisional).
- **D-7.9 · Asignación de cada pieza.** En un punto, cada línea guarda `consumption` (de qué
  asignación y línea salió). Series: por su `transferId`. Por cantidad: FIFO por fecha de envío,
  misma condición primero. Las líneas de la asignación llevan `soldQty`/`soldUnitIds`, así ya no se
  puede devolver lo vendido. El cargo de consignación es un solo asiento por venta.
- **D-7.10 · Precios.** En la principal se sugiere el directo (o el público) y la referencia es
  el directo; en un punto se sugiere el público (o el precio a punto) y la referencia es el precio
  a punto de su última asignación. Se avisa en pantalla bajo la referencia; el servidor avisa bajo
  costo en la principal y bajo precio a punto en un punto (el punto nunca ve el costo).
- **D-7.11 · Venta normal pide cliente** (de esa ubicación); la rápida no. Pago parcial con
  "Cobrado ahora" y abonos después. Métodos: efectivo, tarjeta, transferencia, otro. "Paga con"
  sólo calcula el cambio. Folio `V-0001` por bodega.
- `features/quick-sale` y `features/sales` quedaron en un solo slice `features/sales` (comparten
  carrito). Cajón `vaul` (ya aprobado) como `shared/ui/drawer.tsx`.
- Rutas: `POST /api/sales`, `/api/sales/{id}/cancel`, `/api/sales/{id}/payments`. Movimientos
  `sale` y `sale_cancel` (la unidad vendida queda `sold` con `lastLocationId` y `saleId`).
- Pantallas: botón flotante "Vender" (venta rápida) en todo el panel para quien vende;
  `/{slug}/ventas` (hoy, 7, 30 o 90 días; filtro por vendedor; vendido y por cobrar),
  `/{slug}/ventas/nueva` y `/{slug}/ventas/{id}` (abonar, cancelar, nota PDF y WhatsApp con
  `wa.me`, al teléfono del cliente si tiene).
- Índice nuevo `sales` (`locationId` + `createdAt`): requiere
  `firebase deploy --only firestore:rules,firestore:indexes`.
- Validado en la nube: build, lint (0 warnings), format, test (185) y test:rules (75). La UI no se
  probó con sesión real.
