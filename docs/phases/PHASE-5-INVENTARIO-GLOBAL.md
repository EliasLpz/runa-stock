# Fase 5 · Inventario global, reclasificación, reparaciones y merma

> Estado: abierta · Depende de: Fase 4 · Plan: §4.2, §4.8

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

- [ ] `repairs/{id}`: unitId|productId, qty, supplierId, sentAt, costCents, status
      (`sent | back | lost`), resultCondition, notes.
- [ ] `POST /api/inventory/reclassify`, `POST /api/inventory/repairs` (enviar),
      `POST /api/inventory/repairs/{id}/return`, `POST /api/inventory/write-off`.
- [ ] Reglas + `test:rules` para `repairs` (solo `main`).
- [ ] `features/inventory`: tabla global con filtros (ubicación, condición, proveedor, categoría),
      selección múltiple (base para la Fase 6), historial de movimientos por producto/unidad.
- [ ] Ficha de unidad serializada: serie, condición, ubicación, orden de compra, costo, historial.
- [ ] Pantalla de reparaciones: en curso, vencidas (aviso), costo acumulado por técnico.
- [ ] Escáner en la vista global: escanear → ir a la pieza.
- [ ] Pruebas de cada ruta (incluye cross-tenant y rol).
- [ ] build · lint · format · test · test:rules · commit `feat(fase-5): …`.
