# Fase 9 · Cuenta corriente de puntos y reportes

> Estado: cerrada (29-nov-2026) · Depende de: Fase 7 · Plan: §4.7, §5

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

- [x] Colección `branchLedger` + reglas (`write: false`; lectura bodega y el punto dueño).
- [x] `postLedgerEntry` real (reemplaza el stub de la Fase 6) y conexión con asignaciones y ventas.
- [x] `POST /api/ledger/payments`, `POST /api/ledger/adjustments` (con motivo).
- [x] Estado de cuenta por punto: asignado, vendido, devuelto, cargos, pagos, saldo, antigüedad.
- [x] Tablero "Quién me debe".
- [x] Reportes §5: ganancia del punto, ganancia de la bodega, inventario por ubicación y condición,
      merma por proveedor, ventas por vendedor/ubicación.
- [x] Export CSV de cada reporte (`exportToCsv`).
- [x] Pruebas: saldo cuadra con la suma del libro en los tres modos de pago; devolución revierte.
- [x] build · lint · format · test · test:rules · commit `feat(fase-9): …`.

## Notas de ejecución (29-nov-2026)

Decisiones menores tomadas al implementar (reversibles; avisar si alguna no va):

- **D-9.5 · Saldo en su propio documento.** En vez de `branches/{id}.balanceCents`, el saldo vive
  en `branchBalances/{branchId}` (saldo, cargos, pagos y ajustes acumulados con
  `FieldValue.increment`), escrito por `postLedgerEntry` en la misma transacción que el asiento.
  Así el documento del punto (que ve su gente) no expone la deuda y sus reglas `hasOnly` no
  cambian. Mismas reglas de lectura que el libro.
- **D-9.6 · Antigüedad FIFO.** Pagos y ajustes a favor saldan primero los cargos más viejos; lo
  que queda se reparte en 0-30, 31-60, 61-90 y +90 días (`ledgerAging`). "Quién me debe" ordena
  por saldo y muestra el cargo pendiente más viejo.
- **D-9.7 · Quién ve qué.** Admin de la principal: todas las cuentas, pagos, ajustes y reportes
  con costo y utilidad. Ventas de la principal: cuentas y reportes sin costos (lectura). Admin de
  un punto: sólo su estado de cuenta y sus reportes (su ganancia = venta − precio a punto). La
  gente de ventas u operaciones de un punto no ve la cuenta.
- **D-9.8 · Ganancia de la bodega.** Venta en la principal: venta − costo (`saleCosts`). Venta en
  un punto: precio a punto − costo (lo que la bodega le cobra al punto). Si el costo de la caja
  está provisional (`pending`), el reporte lo marca. Lo cobrado por reparaciones del periodo se
  resta del total.
- **D-9.9 · Merma por proveedor**, no por caja: bajas y pérdidas con su costo
  (`movementCosts`) agrupadas por el proveedor del producto. La caja queda para la Fase 10.
- Pagos con método (efectivo, tarjeta, transferencia, otro) y nota; ajustes con motivo
  obligatorio y switch "a favor del punto". Monto distinto de cero; requiere
  `enableBranchLedger`.
- Rutas: `POST /api/ledger/payments` y `POST /api/ledger/adjustments` (admin de la principal).
- Pantallas: `/{slug}/cuentas` (quién me debe, o el estado del punto activo),
  `/{slug}/cuentas/{branchId}` (estado de cuenta con saldo corrido, periodo y CSV) y
  `/{slug}/reportes` (cinco reportes con periodo y CSV).
- Índice nuevo `branchLedger` (`branchId` + `at`): requiere
  `firebase deploy --only firestore:rules,firestore:indexes`.
- Validado en la nube: build, lint (0 warnings), format, test (200) y test:rules (78). La UI no se
  probó con sesión real.
