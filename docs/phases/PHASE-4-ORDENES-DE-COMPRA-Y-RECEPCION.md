# Fase 4 · Órdenes de compra y recepción con escáner

> Estado: cerrada (29-nov-2026), salvo la prueba de cámara en teléfono real (titular) · Depende de: Fase 3 · Plan: §4.2, §4.3, §4.9, §10

## Por qué

Es el corazón de Charly: le llega una caja surtida o una laptop suelta, la registra pieza por pieza
con su condición, y el sistema sabe cuánto le costó cada cosa.

## Decisiones de la fase

- **D-4.1** Orden de compra = una compra. Líneas `item` (costo por pieza conocido) o `bundle` (caja
  surtida: solo total; el contenido se descubre al recibir). Una orden puede mezclar ambas.
- **D-4.2 Prorrateo (D-2)** solo en `bundle`, al cerrar su recepción: total × `publicPrice` de la
  pieza / Σ `publicPrice` de las vendibles. `scrap` a $0. Pieza sin `publicPrice`: usa el promedio de
  la caja y avisa. Sobrante de centavos a la pieza de mayor valor (la suma cuadra exacta).
- **D-4.3** Reabrir el prorrateo (pieza recibida tarde) re-asigna costo **solo a piezas no vendidas**
  y deja un movimiento `cost_adjust`.
- **D-4.4** Toda escritura de inventario por `/api` con transacción. `stock`, `stockMovements`,
  `units`, `unitCosts` quedan `allow write: if false`.
- **D-4.5 Escáner (D-3)**: pistola por defecto (input con foco + Enter). Botón "Usar cámara":
  `BarcodeDetector` nativo si existe; si no, librería cargada con `import()` dinámico. Proponer
  paquete y versión exactos (candidata `@zxing/browser`) **antes de instalar**; la autorización de
  Elias es para "una librería de escaneo", no para cualquiera.
- **D-4.6** Condiciones: `good · detail · repairable · scrap · parts` (`in_repair` lo pone la Fase 5).

## Tareas atómicas

### 1. Datos y reglas

- [x] `purchaseOrders/{id}`: folio, supplierId, purchasedAt, totalPaidCents, status
      (`draft | receiving | closed`), lines[{lineId, kind, productId?, qty?, unitCostCents?,
      bundleTotalCents?, label}], photos[], notes.
- [x] `units/{id}`: productId, serial, condition, locationId, purchaseOrderId, lineId, status.
- [x] `unitCosts/{id}` y costo por pieza no serializada en `stockCostLayers/{id}` (capas por línea).
- [x] `stock/{productId__condition__locationId}`: qty.
- [x] `stockMovements/{id}`: type (`receive | cost_adjust | …`), productId, unitIds?, qty, from, to,
      condition, purchaseOrderId, lineId, actorUid, actorName, at.
- [x] Reglas: órdenes y costos solo `main` admin; `main` ops lee órdenes sin costo (vista
      `purchaseOrderLines` sin precios o máscara en servidor); `stock` lectura por ubicación.
- [x] `storage.rules`: `workspaces/{wid}/purchaseOrders/{id}/*`.
- [x] Índices: `stock` por `locationId`; `stockMovements` por `purchaseOrderId` + `at`.

### 2. Servidor

- [x] `POST /api/inventory/receive` — una pieza o N iguales: valida línea, crea movimiento,
      actualiza `stock`, crea `unit` si es serializado (serie única por bodega).
- [x] `POST /api/inventory/purchase-orders/{id}/close-bundle` — prorrateo D-4.2.
- [x] `POST /api/inventory/purchase-orders/{id}/close` — cierra la orden; recalcula `avgCostCents`.
- [x] `shared/lib/allocate-cost.ts` puro + pruebas (centavos exactos, merma a 0, sin precio público).
- [x] `tests/server-routes/`: ops de punto no puede recibir en `main`; cross-tenant; serie duplicada.

### 3. Features

- [x] `features/purchase-orders`: crear/editar borrador, líneas mixtas, fotos.
- [x] `features/receiving`: pantalla de recepción con escaneo continuo, botones grandes de condición,
      alta rápida de producto si el código no existe (con el código precargado), contador por línea.
- [x] `features/scanner`: `useScanner()` (pistola), `CameraScanner` (nativo → librería), preferencia
      por dispositivo, manejo de permiso negado.

### 4. UI

- [x] Lista de órdenes con estado y avance de recepción.
- [x] Recepción usable en teléfono (una mano) y escritorio.
- [x] Resumen al cerrar caja: piezas, merma, costo asignado por pieza.

### 5. Cierre

- [x] build · lint · format · test · test:rules.
- [x] Commit `feat(fase-4): órdenes de compra, recepción y prorrateo`.
- [ ] Queda abierto y es del titular: probar la cámara en el teléfono real de un punto (iPhone y Android).

> Pendiente heredado de la Fase 3 (resuelto): al recibir la primera pieza el servidor pone
> `products.hasStock = true` y `firestore.rules` ya no deja cambiar `serialized`. `avgCostCents` se
> escribe en `productCosts/{productId}` (D-3.7).

## Notas de ejecución (29-nov-2026)

- **Librería de escaneo:** `@zxing/browser` 0.2.1 + `@zxing/library` 0.23.0, versión fija,
  autorizadas por Elias el 29-nov-2026 (D-10). Se cargan con `import()` sólo al abrir la cámara;
  donde existe `BarcodeDetector` nativo se usa ese.
- **D-4.7 · Escritura toda por servidor.** También crear y editar órdenes va por `/api`
  (`POST /api/inventory/purchase-orders`, `PATCH …/{id}`): el servidor escribe en la misma
  transacción `purchaseOrders` (completa, sólo admin de la principal) y `purchaseOrderViews` (sin
  `totalPaidCents` ni costos de línea, para operaciones). Folio `OC-0001` con contador por bodega.
- **D-4.8 · Costo de piezas por cantidad en capas.** `stockCostLayers/{orden}__{línea}__{producto}__{condición}`
  guarda `totalCostCents` y `costRemainingCents`; vender de a poco usa `takeFromLayer` (la última
  pieza se lleva el residuo exacto). Las serializadas llevan su costo en `unitCosts/{unitId}`.
- **D-4.9 · Costo promedio acumulado.** `productCosts.avgCostCents = costedTotalCents / costedQty`
  sobre todo lo recibido con costo conocido (excluye merma). Las líneas `item` cuentan al recibir;
  las cajas al prorratear, y re-prorratear ajusta con la diferencia. Cerrar la orden no recalcula:
  sólo exige cajas prorrateadas y avisa de piezas sin recibir o de lo pagado que no cuadra.
- **Avisa y no bloquea:** recibir más piezas que las de una línea `item` se permite con aviso; lo
  pagado distinto de la suma de líneas se avisa al guardar, en el detalle y al cerrar.
- Serie/IMEI única por bodega con `serialIndex/{serie}` (servidor). Recibir en una caja ya
  prorrateada la reabre; volver a prorratear deja `cost_adjust`.
- Rutas: `/{slug}/compras`, `/{slug}/compras/{id}`, `/{slug}/compras/{id}/recibir`. Módulo
  `purchaseOrders` con bandera `enablePurchaseOrders` (también en servidor con
  `assertFeatureEnabled`). Alta rápida de producto desde la recepción con el código precargado.
- Índices nuevos en `firestore.indexes.json` (`stockMovements` por orden + fecha, `stock` por
  ubicación + producto): requieren `firebase deploy --only firestore:indexes`.
- Validado en la nube: build, lint, format, test (139) y test:rules (66). La UI no se probó con
  sesión real ni con cámara.
