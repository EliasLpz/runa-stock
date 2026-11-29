# Fase 4 · Órdenes de compra y recepción con escáner

> Estado: abierta · Depende de: Fase 3 · Plan: §4.2, §4.3, §4.9, §10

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

- [ ] `purchaseOrders/{id}`: folio, supplierId, purchasedAt, totalPaidCents, status
      (`draft | receiving | closed`), lines[{lineId, kind, productId?, qty?, unitCostCents?,
      bundleTotalCents?, label}], photos[], notes.
- [ ] `units/{id}`: productId, serial, condition, locationId, purchaseOrderId, lineId, status.
- [ ] `unitCosts/{id}` y costo por pieza no serializada en `stockCostLayers/{id}` (capas por línea).
- [ ] `stock/{productId__condition__locationId}`: qty.
- [ ] `stockMovements/{id}`: type (`receive | cost_adjust | …`), productId, unitIds?, qty, from, to,
      condition, purchaseOrderId, lineId, actorUid, actorName, at.
- [ ] Reglas: órdenes y costos solo `main` admin; `main` ops lee órdenes sin costo (vista
      `purchaseOrderLines` sin precios o máscara en servidor); `stock` lectura por ubicación.
- [ ] `storage.rules`: `workspaces/{wid}/purchaseOrders/{id}/*`.
- [ ] Índices: `stock` por `locationId`; `stockMovements` por `purchaseOrderId` + `at`.

### 2. Servidor

- [ ] `POST /api/inventory/receive` — una pieza o N iguales: valida línea, crea movimiento,
      actualiza `stock`, crea `unit` si es serializado (serie única por bodega).
- [ ] `POST /api/inventory/purchase-orders/{id}/close-bundle` — prorrateo D-4.2.
- [ ] `POST /api/inventory/purchase-orders/{id}/close` — cierra la orden; recalcula `avgCostCents`.
- [ ] `shared/lib/allocate-cost.ts` puro + pruebas (centavos exactos, merma a 0, sin precio público).
- [ ] `tests/server-routes/`: ops de punto no puede recibir en `main`; cross-tenant; serie duplicada.

### 3. Features

- [ ] `features/purchase-orders`: crear/editar borrador, líneas mixtas, fotos.
- [ ] `features/receiving`: pantalla de recepción con escaneo continuo, botones grandes de condición,
      alta rápida de producto si el código no existe (con el código precargado), contador por línea.
- [ ] `features/scanner`: `useScanner()` (pistola), `CameraScanner` (nativo → librería), preferencia
      por dispositivo, manejo de permiso negado.

### 4. UI

- [ ] Lista de órdenes con estado y avance de recepción.
- [ ] Recepción usable en teléfono (una mano) y escritorio.
- [ ] Resumen al cerrar caja: piezas, merma, costo asignado por pieza.

### 5. Cierre

- [ ] build · lint · format · test · test:rules.
- [ ] Commit `feat(fase-4): órdenes de compra, recepción y prorrateo`.
- [ ] Queda abierto y es del titular: probar la cámara en el teléfono real de un punto (iPhone y Android).

> Pendiente heredado de la Fase 3: al recibir la primera pieza de un producto, bloquear el cambio de
> `products.serialized` (por servidor o con una bandera `hasStock` que las reglas puedan leer).
> `avgCostCents` se escribe en `productCosts/{productId}` (D-3.7), no en `productPricing`.
