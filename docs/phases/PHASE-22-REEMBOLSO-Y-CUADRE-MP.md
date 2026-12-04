# Fase 22 · Reembolsar desde Runa y cuadrar contra lo que deposita Mercado Pago

> Estado: hecha en `develop` (3-dic-2026); falta la prueba con la cuenta de Charly · Depende de: Fases 18 y 21 · Rama: `develop` · Análisis:
> `/mnt/project-files/hoja-de-ruta/HOJA-DE-RUTA-IDEAS.md` §3.4 · Sale en la 1.9.0 (Fases 20 a 25 juntas)

## Por qué

Hoy un reembolso se hace en la app de Mercado Pago y Runa sólo lo refleja. Y nadie sabe cuánto se
quedó Mercado Pago de comisión ni qué ya cayó a la cuenta: el contador lo pide (1.8) y el dueño
quiere ver la ganancia después de comisiones. Esta fase hace las dos cosas sin salir de Runa.

## Decisiones de la fase

- **D-22.1 · Reembolsar desde la venta.** En el detalle de una venta o cotización con pagos de
  Mercado Pago (en línea o terminal), "Reembolsar en Mercado Pago": se elige el pago, el monto
  (todo lo que queda de ese pago o menos) y un **motivo obligatorio**. Confirma antes, porque no se
  deshace. Va por `POST /api/payments/refund` → `POST /v1/orders/{id}/refund` (vacío = total;
  parcial con `transactions[{id, amount}]`) con `X-Idempotency-Key` fija por pago, monto y lo ya
  reembolsado (un doble toque no devuelve dos veces).
- **D-22.2 · Quién.** El admin de la ubicación del documento, el mismo que conecta la cuenta (D-P3):
  en un punto, ni el dueño ni ventas. El servidor lo revisa; la UI sólo esconde el botón.
- **D-22.3 · Cómo se asienta.** La respuesta de Mercado Pago (la orden ya con su reembolso) entra por
  `applyPayment` como cualquier aviso: abono negativo con el mismo método del pago (D-P12) y el aviso
  "Se reembolsó…". Si el webhook llega primero, no se duplica. El motivo, quién y cuándo quedan en
  `refundLog` del documento (los últimos 20) y se ven en el detalle. Reembolsar **no cancela** la
  venta: si regresó la mercancía, se cancela aparte, como hoy.
- **D-22.4 · Cuadre con el reporte de liberaciones.** Mercado Pago no da comisión ni depósito en la
  orden; sí en su **reporte de dinero liberado** (`/v1/account/release_report`). Ajustes → Cobro →
  "Depósitos y comisiones": el admin pide el reporte de un periodo (7, 30 o 90 días), Mercado Pago lo
  arma en unos minutos y "Revisar" lo baja, lo lee y lo guarda. La configuración del reporte la
  pone Runa la primera vez (columnas, `;`, hora de México). Si la cuenta ya tiene una, sólo le
  agrega las columnas que falten y deja lo demás como está.
- **D-22.5 · Qué se guarda.** Cada renglón liberado que es de Runa (su `EXTERNAL_REFERENCE` es
  `{wid}_{intento}` o su orden es una de Runa) va a `paymentSettlements/{id}` con ubicación,
  intento, documento y folio, tipo (pago, reembolso, contracargo), bruto, comisión (Mercado Pago +
  meses sin intereses), impuestos retenidos, neto y fecha de depósito. El id es el del renglón: correr
  el mismo periodo dos veces no duplica (va con la ubicación adelante, por si dos ubicaciones
  conectan la misma cuenta). Lo que no es de Runa (ventas hechas fuera) se cuenta aparte
  como "otros movimientos". Lo lee sólo el admin de esa ubicación (como la cuenta, D-P3); lo escribe
  el servidor.
- **D-22.6 · Qué se enseña.** Totales del periodo (cobrado, comisión, impuestos retenidos, neto
  depositado y otros movimientos) y la lista por depósito con su folio. Es la base del reporte para
  el contador (1.8) y de la ganancia neta de comisiones.
- **D-22.7 · Sin cron por ahora.** El reporte se pide a mano; Cloud Scheduler (D-R2) llega con los
  resúmenes de la 1.8.
- **D-22.8 · Pruebas reales.** El simulador reembolsa y entrega un reporte vacío. Con la cuenta de
  Charly: un reembolso parcial y uno total (en línea y de terminal) y un reporte de 30 días que
  cuadre contra la app de Mercado Pago. Lo que el reporte trae en `EXTERNAL_REFERENCE` para órdenes
  no está documentado: se casa también por la orden (`ORDER_MP`/`SOURCE_ID`).

## Notas de implementación

- Modelo: `entities/payment/model/refund.ts` (`refundablePayments`) y `model/settlement.ts`
  (columnas, lectura del CSV, id del renglón, esquemas, `settlementTotals`).
- Adaptador: `refundPayment`, `requestReleaseReport`, `getReleaseReportTask`,
  `downloadReleaseReport` (opcionales en `PaymentProvider`; el simulador reembolsa y entrega un
  reporte vacío).
- Servidor: `api/refund.server.ts` (busca el intento del pago, llave idempotente, `refundLog`) y
  `api/settlement.server.ts` (pedir y revisar; casa por referencia y por orden).
- Rutas: `POST /api/payments/refund` y `POST /api/payments/settlements` (`action: request | check`).
- Datos: `paymentSettlementRuns/{locationId}` (el último reporte pedido) y
  `paymentSettlements/{locationId}_{renglón}` con índice `locationId` + `releasedAt`.
- UI: `RefundButton` y `RefundLogNote` en la venta y la cotización; `SettlementsCard` en Ajustes →
  Cobro, bajo la terminal.

## Fuera de alcance

- Reembolsar pagos registrados a mano (efectivo, transferencia): eso es fuera de Runa, como hoy.
- Ajustar la utilidad de Reportes con la comisión: va con el reporte del contador (1.8).
- Reporte de liquidaciones (`settlement_report`): el de liberaciones basta para saber qué cayó.

## Tareas atómicas

### 22.1 · Reembolsar

- [x] Adaptador `refundPayment` (Mercado Pago y simulador) con pruebas.
- [x] `POST /api/payments/refund` con `refundLog`, pruebas de permiso, tope y doble toque.
- [x] Diálogo "Reembolsar en Mercado Pago" en la venta y la cotización.

### 22.2 · Cuadre

- [x] Adaptador del reporte de liberaciones (configurar, pedir, revisar, bajar) y lectura del CSV.
- [x] `POST /api/payments/settlements` (pedir y revisar), `paymentSettlements` y su regla.
- [x] Tarjeta "Depósitos y comisiones" en Ajustes → Cobro.

### 22.3 · Cierre

- [x] Guía, `ARCHITECTURE.md` §5, `docs/PRUEBAS-MANUALES.md`, `docs/NOVEDADES.md`.
- [ ] Prueba con la cuenta de Charly (Elias).
- [ ] Release y `firebase deploy --only firestore` (Elias).
