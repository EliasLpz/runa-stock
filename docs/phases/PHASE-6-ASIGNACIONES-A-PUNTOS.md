# Fase 6 · Asignaciones a puntos

> Estado: abierta · Depende de: Fase 5 · Plan: §4.4, §4.5, §4.7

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

- [ ] Instalar `@react-pdf/renderer` (autorizado en D-10) para la remisión.
- [ ] Esquema `transfers` + reglas: `main` admin/ventas escriben borrador; el punto destino lee las suyas.
- [ ] `POST /api/transfers` (crear/enviar), `/api/transfers/{id}/receive`, `/api/transfers/{id}/return`
      (devolución total o parcial), todas transaccionales con movimientos.
- [ ] `features/transfers`: desde la selección múltiple de la Fase 5 → diálogo con tabla editable,
      "aplicar precio a todos", total, forma de pago. N=1 usa el mismo diálogo.
- [ ] Para serializados: elegir qué series van.
- [ ] Vista del punto: asignaciones por recibir, recibir con escaneo opcional.
- [ ] Remisión PDF (folio, líneas, precios a punto, forma de pago, firmas).
- [ ] Inventario del punto: su `stock` por condición.
- [ ] Avisa y no bloquea: precio a punto por debajo del costo.
- [ ] Pruebas: un punto no ve asignaciones de otro; devolución reintegra stock y revierte cargo.
- [ ] build · lint · format · test · test:rules · commit `feat(fase-6): …`.
