# Fase 10 · Rentabilidad por compra, caja y producto

> Estado: cerrada (29-nov-2026) · Depende de: Fase 9 · Plan: §4.3

## Por qué

"¿De verdad estoy ganando o tengo que subir precios?"

## Decisiones de la fase

- **D-10.1** Ingreso atribuido de una pieza = lo que Charly recibió (precio a punto en asignaciones,
  precio de venta en ventas directas, venta de merma).
- **D-10.2** Tres niveles: orden de compra, caja surtida, producto. Estado abierto mientras quede
  stock; proyección con `directPrice` de lo restante.
- **D-10.3** Reparaciones restan; merma con valor 0 no resta dos veces (ya va en el prorrateo).

## Tareas atómicas

- [x] `shared/lib/profitability.ts` puro + pruebas.
- [x] Vista de orden de compra: pagado, recuperado, por recuperar, proyección, % merma.
- [x] Vista de producto: margen real vs `avgCost`, sugerencia "sube precio" (avisa, no cambia nada).
- [x] Ranking de proveedores por rentabilidad y merma.
- [x] build · lint · format · test · commit `feat(fase-10): …`.

## Notas de ejecución (29-nov-2026)

- **D-10.4 · Se arma con lo que ya existe, sin escrituras nuevas.** Cada pieza sabe de qué línea
  de compra es: las capas (`stockCostLayers`, id `{orden}__{línea}__…`) y las series
  (`unitCosts.purchaseOrderId/lineId`). Cada venta guarda en `saleCosts.lines[].portions` qué capas
  consumió. Con eso `entities/profitability/server.ts` liga lo vendido a su compra; ninguna ruta de
  inventario cambió.
- **D-10.5 · El ingreso se reconoce al vender** (D-10.1): en la principal, el precio de la línea
  menos su parte del descuento de la venta; en un punto, el precio a punto de las asignaciones de
  las que salió (`consumption`), sea crédito o consignación. Lo asignado a crédito que el punto
  todavía no vende cuenta como "queda" (se proyecta) y no como recuperado: así una devolución no
  deshace un ingreso ya contado. La merma vendida entra como cualquier venta.
- **D-10.6 · Proyección** con el precio directo (`productPricing`) de lo que queda en cualquier
  ubicación (principal, puntos, tránsito, reparación). La merma se proyecta en $0; lo que no tiene
  precio directo se cuenta aparte ("sin precio"), no se inventa.
- **D-10.3 aplicado:** reparaciones = `extraCostCents` de las capas + `repairCostsCents` de las
  series; se restan del resultado. La merma de la caja no resta otra vez: el resultado usa lo
  pagado, no el costo prorrateado. % merma = piezas en condición merma sobre lo recibido.
- **Por producto:** margen real (ingreso − costo de capa o serie) y margen del precio directo
  sobre `avgCost`. Sugerencia (sólo aviso) bajo 15 % o bajo costo.
- **Proveedores:** resultado proyectado sobre lo invertido (pagado + reparaciones), con % merma.
- Servidor: `POST /api/reports/profitability` (dueño o admin de la principal, sólo lee; lee las
  colecciones completas bajo demanda). UI: pestaña "Rentabilidad" en Reportes y tarjeta en el
  detalle de la orden de compra.
- Pruebas: `shared/lib/profitability.test.ts`, `tests/server-routes/profitability.test.ts`.
