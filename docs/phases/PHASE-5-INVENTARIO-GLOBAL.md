# Fase 5 · Inventario global, reclasificación, reparaciones y merma

> Estado: cerrada (29-nov-2026) · Depende de: Fase 4 · Plan: §4.2, §4.8

## Por qué

Charly necesita ver todo lo que tiene, dónde está y en qué estado, y mover piezas entre estados:
"este mouse en realidad tiene detalle", "esta laptop la mando a reparar".

## Decisiones de la fase

- **D-5.1** Vista global = matriz producto × ubicación × condición, solo `main` admin/ventas/ops
  (ventas sin costos).
- **D-5.2** Reclasificar = movimiento `reclassify` (from condición → to condición), nunca edición.
- **D-5.3** Reparación: ubicación `repair:{supplierId}`, condición `in_repair`. Al volver, condición
  resultante y costo de reparación que se suma al costo de la pieza.
- **D-5.4** Baja definitiva (`written_off`) con motivo; no borra nada.

## Tareas atómicas

- [x] `repairs/{id}`: unitId|productId, qty, supplierId, sentAt, costCents, status
      (`sent | back | lost`), resultCondition, notes.
- [x] `POST /api/inventory/reclassify`, `POST /api/inventory/repairs` (enviar),
      `POST /api/inventory/repairs/{id}/return`, `POST /api/inventory/write-off`.
- [x] Reglas + `test:rules` para `repairs` (solo `main`).
- [x] `features/inventory`: tabla global con filtros (ubicación, condición, proveedor, categoría),
      selección múltiple (base para la Fase 6), historial de movimientos por producto/unidad.
- [x] Ficha de unidad serializada: serie, condición, ubicación, orden de compra, costo, historial.
- [x] Pantalla de reparaciones: en curso, vencidas (aviso), costo acumulado por técnico.
- [x] Escáner en la vista global: escanear → ir a la pieza.
- [x] Pruebas de cada ruta (incluye cross-tenant y rol).
- [x] build · lint · format · test · test:rules · commit `feat(fase-5): …`.

## Notas de ejecución (29-nov-2026)

Decisiones menores tomadas al implementar (reversibles; avisar si alguna no va):

- **D-5.5 · Las capas de costo se parten al mover.** Reclasificar o mandar a reparar piezas por
  cantidad mueve su pedazo de capa (`qtyReceived`, `qtyRemaining` y costo con `takeFromLayer`) a una
  capa con la nueva condición y ubicación; la suma de `qtyReceived` por línea no cambia, así el
  prorrateo de la caja sigue cuadrando, y una pieza reclasificada a merma queda en $0 al volver a
  prorratear. Dar de baja consume la capa como una venta. Las capas nuevas guardan `locationId`,
  `repairId`, `frozen` y `createdAt` (FIFO); las de la Fase 4 sin `locationId` cuentan como `main`.
- **D-5.6 · Reparación congela el costo.** Las piezas por cantidad que van a reparación pasan a una
  capa propia (`…__r{repairId}`, `frozen`) que el prorrateo ya no toca; por eso su caja debe estar
  prorrateada antes de mandarlas (409 si no). Lo que cobra el técnico va en `extraCostCents` y no
  cuenta como costo de la caja. Las series no lo necesitan: su reparación va en
  `unitCosts.repairCostsCents`, aparte del costo prorrateado.
- **D-5.7 · Costo promedio = compra.** `productCosts.avgCostCents` sigue siendo el promedio de
  compra (D-4.9); la reparación se suma a la pieza, no al promedio. Reclasificar no mueve el
  promedio; re-prorratear sí retira lo que una pieza pasada a merma aportaba.
- **D-5.8 · Costo de la reparación sólo admin.** Operaciones manda y recibe reparaciones, pero el
  costo sólo lo captura el admin (al recibir o después con `POST …/repairs/{id}/cost`). Espejo
  `repairViews` sin `costCents`, como `purchaseOrderViews`.
- **D-5.9 · Merma con costo aparte.** Bajas y pérdidas guardan lo que costaba la pieza en
  `movementCosts/{movementId}` (sólo admin): el libro `stockMovements` lo lee toda la principal y
  no lleva costos. Una unidad dada de baja queda `written_off` en la ubicación `written_off` con
  `lastLocationId` y motivo; en el prorrateo cuenta como vendida (costo fijo).
- Una serie por reparación (`unitId`); por cantidad, N piezas de una condición. Fecha esperada
  por días (14 por omisión): pasada la fecha se avisa como vencida. Folio `REP-0001`.
- Rutas: `POST /api/inventory/reclassify`, `/write-off`, `/repairs`, `/repairs/{id}/return`,
  `/repairs/{id}/cost`. Admin u operaciones de la principal (costo: sólo admin). Sin bandera:
  `guardInventory` acepta `flag: null`.
- Pantallas: `/{slug}/inventario` (existencias y series, filtros, escáner, selección múltiple,
  ficha lateral por producto con historial), `/{slug}/inventario/unidades/{id}` y
  `/{slug}/reparaciones` (en curso, historial y, para el admin, pagado por técnico). Módulo nuevo
  `repairs` en la matriz (principal: admin y operaciones). `ConditionPicker` pasó a
  `entities/inventory`.
- Índices nuevos (`stockMovements` por producto + fecha y por `unitIds` + fecha): requieren
  `firebase deploy --only firestore:indexes`.
- Validado en la nube: build, lint (0 warnings), format, test (153) y test:rules (69). La UI no se
  probó con sesión real.
