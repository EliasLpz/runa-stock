# Fase 24 · Te avisamos cuando algo se está acabando y reporte para tu contador

> Estado: hecha en `develop` (3-dic-2026); falta el secreto, Cloud Scheduler y reglas (Elias) · Depende de: Fases 5 (existencias), 9 (push), 11 (solicitudes),
> 22 (cuadre) · Rama: `develop` · Análisis: `/mnt/project-files/hoja-de-ruta/HOJA-DE-RUTA-IDEAS.md`
> §5.1 y §5.2 · Sale en la 1.9.0 (Fases 20 a 25 juntas)

## Por qué

"Se está acabando" en Inicio usa un número fijo (3) para todo y sólo sirve si alguien entra a
verlo. Un cargador que se vende diario necesita aviso con 10; una laptop, con 1. Y al contador hoy
se le mandan los totales de Reportes, cuando lo que pide es el detalle: una fila por venta y una
por pago del mes.

## Decisiones de la fase

### Alertas de existencia baja

- **D-24.1 · Mínimo por producto y ubicación.** `workspaces/{wid}/stockAlertSettings/{locationId}`
  guarda `minimums: { [productId]: n }`. Sin mínimo vale 3 (lo de hoy); `0` = no avisar de ese
  producto. Se pone en Existencias, en el renglón "buen estado" de cada producto ("Mín."). Lo
  cambian admin y ventas de esa ubicación (los mismos que ponen precio) por
  `POST /api/inventory/minimums`; lo lee quien ve las existencias de la ubicación.
- **D-24.2 · Qué cuenta.** Lo que se puede vender: buen estado + con detalle, en esa ubicación.
  Inicio usa el mismo mínimo (en la principal, que suma la bodega y sus puntos, el de la principal).
- **D-24.3 · Aviso al cruzar, no cada vez que baja.** `StockBook` sabe cuánto cambió lo vendible
  de cada producto y ubicación en la operación; después de la transacción, el servidor lee lo que
  quedó y, si antes estaba arriba del mínimo y ahora quedó en él o abajo, avisa. Resurtir y volver a
  bajar vuelve a avisar. Lo hacen las rutas que bajan existencias: venta (también la de la tienda y
  al aprobar cotización), asignación enviada, devolución de un punto, merma, reclasificar y
  reparaciones. Un aviso nunca tumba la operación.
- **D-24.4 · Push al momento** a admin y ventas de esa ubicación (el dueño, como admin, en todas),
  con el producto, lo que queda y "Ver existencias". Evento `low-stock` con su bitácora (`pushLog`).
- **D-24.5 · Correo diario** (D-R2, Cloud Scheduler): cada cruce deja `lowStockAlerts/{wid}__{loc}__{producto}`
  (sólo servidor). `POST /api/cron/low-stock` (con `CRON_SECRET`) junta los pendientes por bodega y
  ubicación, quita los que ya se resurtieron y manda un correo al admin de esa ubicación (en la
  principal, también al dueño) con la lista y "Ver existencias". Elias crea el trabajo en Cloud
  Scheduler (diario, 8 AM hora de México).
- **D-24.6 · Cada quien apaga lo suyo.** `users/{uid}.alertPrefs` (`lowStockPush`,
  `lowStockEmail`, encendidos por omisión) por `POST /api/account/alert-prefs`; los interruptores viven
  en la tarjeta "Se está acabando" de Inicio.
- **D-24.7 · Pedir surtido.** En un punto, la tarjeta "Se está acabando" tiene "Pedir surtido": crea
  la solicitud de surtido (Fase 11) con lo que está en o bajo su mínimo, pidiendo lo que falta para
  llegar al doble del mínimo. Se revisa antes de mandarla.

### Reporte para el contador

- **D-24.8 · Dos archivos del mes y la ubicación**, en Reportes → "Reporte para tu contador":
  Es una pestaña más de Reportes ("Para tu contador"), con el mismo alcance: el admin de la
  principal elige "Todas" o una ubicación; ventas de la principal, la principal; el admin de un
  punto, el suyo.
  1. **Ventas**: una fila por venta (también canceladas, marcadas): fecha, folio, ubicación,
     cliente, subtotal antes de IVA, IVA, descuento, envío, total, lo cobrado por método (efectivo,
     tarjeta, transferencia, en línea, otro), saldo y estado.
  2. **Pagos por fecha de cobro**: una fila por abono (los reembolsos en negativo): fecha, folio,
     método, monto, referencia, quién lo registró y, si es de Mercado Pago y ya está en el cuadre
     (Fase 22), comisión, impuestos retenidos, neto y fecha de depósito. Cuenta el abono aunque la
     venta sea de hasta seis meses antes; los anticipos de una cotización que todavía no es venta
     salen como "Anticipo de cotización" (los de una que ya es venta van con la venta, para no
     contarlos dos veces).
- **D-24.9 · IVA** con la tasa de Ajustes → PDF (precios con IVA incluido, D de la octava tanda); con
  tasa 0 sale en cero.
- **D-24.10 · CSV con BOM** (Excel abre bien los acentos), sin dependencias, armado en el
  navegador con lo que Reportes ya lee. El cuadre de Mercado Pago sólo lo ve el admin de esa
  ubicación; si no, esas columnas salen vacías.

## Notas de implementación

- Modelo puro: `entities/inventory/model/low-stock.ts` (`lowStockMinimum`, `isLow`, `crossedLow`,
  `restockQty`, `parseAlertPrefs`). Servidor: `StockBook.sellableChanges()`,
  `entities/inventory/server/low-stock.ts` (`checkLowStock`, `withLowStockCheck`,
  `sendLowStockDigests`); `notifyLowStock` en `entities/push/server.ts`.
- `createSale` (venta, tienda, cotización aprobada) llama `checkLowStock` después de su
  transacción; asignar, devolver, merma, reclasificar y mandar a reparar van envueltas en
  `withLowStockCheck`.
- Rutas: `/api/inventory/minimums`, `/api/account/alert-prefs` y `/api/cron/low-stock`
  (`Authorization: Bearer {CRON_SECRET}`; sin la variable responde 503).
- UI: `LowStockMinimumEditor` en Existencias, `LowStockAlertPrefs` y "Pedir surtido"
  (`NewRequestDialog` con `initialLines`) en Inicio.
- Contador: `widgets/reports/model/accountant.ts` (`accountantSalesRows`, `accountantPaymentRows`,
  `depositFor`) y `AccountantTab`; el CSV sale con `exportToCsv` (con BOM).

## Fuera de alcance

- Mínimos por calidad (sólo por producto).
- Resumen semanal o por WhatsApp.
- Formato del SAT o contabilidad electrónica: el contador lo arma con estos archivos.

## Tareas atómicas

### 24.1 · Alertas

- [x] Modelo (`entities/inventory/model/low-stock.ts`), `stockAlertSettings` con regla y prueba.
- [x] `StockBook.sellableChanges()` y `checkLowStock` después de cada transacción que baja
      existencias; push `low-stock`; `lowStockAlerts`.
- [x] `POST /api/inventory/minimums`, `POST /api/account/alert-prefs`, `POST /api/cron/low-stock` con
      pruebas.
- [x] Mínimo en Existencias; Inicio con mínimos, interruptores y "Pedir surtido".

### 24.2 · Contador

- [x] Modelo puro de los dos CSV con pruebas.
- [x] "Para tu contador" en Reportes.

### 24.3 · Cierre

- [x] Guía, `ARCHITECTURE.md` §5, `.env.example` y runbook (`CRON_SECRET`),
      `docs/PRUEBAS-MANUALES.md`, `docs/NOVEDADES.md`.
- [ ] Secreto `CRON_SECRET` y trabajo de Cloud Scheduler (Elias).
- [ ] Release y `firebase deploy --only firestore` (Elias).
