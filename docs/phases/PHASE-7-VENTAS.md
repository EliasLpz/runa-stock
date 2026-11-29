# Fase 7 · Ventas rápida y normal

> Estado: abierta · Depende de: Fase 6 · Plan: §4.6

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

- [ ] Esquema `sales` (centavos) + reglas (lectura por ubicación, `write: false`).
- [ ] `POST /api/sales` y `POST /api/sales/{id}/cancel` transaccionales.
- [ ] `features/quick-sale`: botón flotante, carrito con escáner, cliente opcional.
- [ ] `features/sales`: venta normal con cliente, varias líneas, pago parcial y método.
- [ ] Lista de ventas por ubicación, filtros por vendedor y fecha.
- [ ] Nota de venta (PDF simple) y enlace `wa.me` para mandarla.
- [ ] Pruebas: FIFO de consignación; vendedor de "Tía" no vende stock de "Papás"; sin stock → 409.
- [ ] build · lint · format · test · test:rules · commit `feat(fase-7): …`.
