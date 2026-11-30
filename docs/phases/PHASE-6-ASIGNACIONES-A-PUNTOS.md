# Fase 6 · Asignaciones a puntos

> Estado: cerrada (29-nov-2026) · Depende de: Fase 5 · Plan: §4.4, §4.5, §4.7

## Por qué

Charly le deja mercancía al primo a $280 y al amigo a $330. Hay que registrarlo en bloque, con el
precio congelado y la forma de pago, porque de ahí sale lo que le deben.

## Decisiones de la fase

- **D-6.1** `transfers/{id}` con líneas y `branchPriceCents` **congelado** (snapshot).
- **D-6.2** `paymentMode`: `prepaid | consignment | credit`. Default del punto, editable por asignación.
- **D-6.3** Estados `draft → sent → received`; el stock sale de `main` en `sent` (en tránsito) y entra
  al punto en `received` (lo confirma el punto). Rechazar recepción = devolver.
- **D-6.4** Precio sugerido por punto: último precio usado para ese producto en ese punto, o
  `directPrice × (1 + branches.defaultMarkupPct)`.
- **D-6.5** Merma y piezas también se asignan, con su condición.
- **D-6.6** Traspaso directo entre puntos: fuera de V1 (pasa por la bodega).
- **D-6.7** El cargo a la cuenta del punto (Fase 9) se escribe aquí en `credit`/`prepaid`; la Fase 9
  crea la colección — esta fase deja la llamada detrás de una función `postLedgerEntry` ya probada.

## Tareas atómicas

- [x] Instalar `@react-pdf/renderer` (autorizado en D-10) para la remisión.
- [x] Esquema `transfers` + reglas: `main` admin/ventas escriben borrador; el punto destino lee las suyas.
- [x] `POST /api/transfers` (crear/enviar), `/api/transfers/{id}/receive`, `/api/transfers/{id}/return`
      (devolución total o parcial), todas transaccionales con movimientos.
- [x] `features/transfers`: desde la selección múltiple de la Fase 5 → diálogo con tabla editable,
      "aplicar precio a todos", total, forma de pago. N=1 usa el mismo diálogo.
- [x] Para serializados: elegir qué series van.
- [x] Vista del punto: asignaciones por recibir, recibir con escaneo opcional.
- [x] Remisión PDF (folio, líneas, precios a punto, forma de pago, firmas).
- [x] Inventario del punto: su `stock` por condición.
- [x] Avisa y no bloquea: precio a punto por debajo del costo.
- [x] Pruebas: un punto no ve asignaciones de otro; devolución reintegra stock y revierte cargo.
- [x] build · lint · format · test · test:rules · commit `feat(fase-6): …`.

## Notas de ejecución (29-nov-2026)

Decisiones menores tomadas al implementar (reversibles; avisar si alguna no va):

- **D-6.8 · En camino es una ubicación.** Al enviar, las piezas pasan de `main` a
  `transit:{transferId}` (stock, unidades `assigned` y capas de costo, que se parten como en D-5.5);
  al recibir pasan al punto (unidades `in_stock`). En camino no cuenta como existencia vendible
  (`isStockLocation`) y el inventario global la muestra como "En camino a un punto".
- **D-6.9 · Se recibe todo lo que sigue en camino.** Recibir no es parcial: escanear sólo palomea.
  Si falta o llegó mal algo, primero se rechaza (devolución desde `transit`) y luego se recibe el
  resto. Una asignación queda `returned` cuando todo volvió a la bodega.
- **D-6.10 · Cuenta del punto.** `credit` genera un cargo por el total al enviar; `prepaid`, cargo
  y pago por el mismo monto (saldo 0, queda el rastro); `consignment` no toca la cuenta (se cobra al
  vender, Fase 9). Devolver o rechazar escribe un ajuste negativo por lo devuelto al precio
  congelado, salvo en consignación. `postLedgerEntry` ya escribe `branchLedger`; la colección sigue
  cerrada a lectura hasta la Fase 9.
- **D-6.11 · Precio sugerido.** Último precio a ese punto (`branchPrices/{branchId__productId}`,
  lo guarda el servidor al enviar); si no hay, precio directo × (100 + `defaultMarkupPct`)/100;
  luego precio directo; luego precio al público. `branches.defaultMarkupPct` (0–1000 %) es campo
  nuevo del punto, opcional.
- **D-6.12 · Quién hace qué.** Asignan admin y ventas de la principal (bandera
  `enableAssignments`). Recibe admin u operaciones del punto destino, o el admin de la principal
  (por si el punto no puede). Devuelven admin u operaciones del punto, o admin y ventas de la
  principal. Borradores: sólo se editan o cancelan sin mover piezas. Folio `AS-0001`.
- Avisa y no bloquea: precio a punto bajo costo (sin decir el costo, para que ventas no lo vea) y
  piezas sin capa de costo.
- Rutas: `POST /api/transfers` (crear, editar borrador, enviar), `/api/transfers/{id}/receive`,
  `/return` y `/cancel`. Todo en transacción con movimientos `transfer_send`, `transfer_receive` y
  `transfer_return`.
- Pantallas: en el inventario, "Asignar a punto" en la barra de selección (filas de la principal,
  no en reparación). `/{slug}/asignaciones` (lista con filtros) y su detalle; en un punto,
  `/{slug}/existencias` (piezas por condición, por recibir e historial) y
  `/{slug}/existencias/asignaciones/{id}`. Remisión PDF con `@react-pdf/renderer` 4.9.0 cargado
  bajo demanda.
- Índice nuevo `transfers` (`toLocationId` + `createdAt`): requiere
  `firebase deploy --only firestore:rules,firestore:indexes`.
- Validado en la nube: build, lint (0 warnings), format, test (167) y test:rules (73). La UI no se
  probó con sesión real.
