# Fase 9 · Cuenta corriente de puntos y reportes

> Estado: abierta · Depende de: Fase 7 · Plan: §4.7, §5

## Por qué

"¿Cuánto me debe cada punto, cuánto ganó él y cuánto gané yo?" Es la pregunta que hizo nacer el
sistema.

## Decisiones de la fase

- **D-9.1** `branchLedger` inmutable (`charge | payment | adjustment`, centavos). Corrección = ajuste.
- **D-9.2** Saldo = Σ cargos − Σ pagos; se denormaliza en `branches/{id}.balanceCents` por servidor
  en la misma transacción (lectura barata en el tablero).
- **D-9.3** Solo `main` admin asienta pagos. El admin del punto ve su estado de cuenta.
- **D-9.4** Reportes calculados al vuelo por periodo; si el costo de lecturas duele, resumen mensual
  en fase propia (se mide, no se supone).

## Tareas atómicas

- [ ] Colección `branchLedger` + reglas (`write: false`; lectura bodega y el punto dueño).
- [ ] `postLedgerEntry` real (reemplaza el stub de la Fase 6) y conexión con asignaciones y ventas.
- [ ] `POST /api/ledger/payments`, `POST /api/ledger/adjustments` (con motivo).
- [ ] Estado de cuenta por punto: asignado, vendido, devuelto, cargos, pagos, saldo, antigüedad.
- [ ] Tablero "Quién me debe".
- [ ] Reportes §5: ganancia del punto, ganancia de la bodega, inventario por ubicación y condición,
      merma por proveedor, ventas por vendedor/ubicación.
- [ ] Export CSV de cada reporte (`exportToCsv`).
- [ ] Pruebas: saldo cuadra con la suma del libro en los tres modos de pago; devolución revierte.
- [ ] build · lint · format · test · test:rules · commit `feat(fase-9): …`.
