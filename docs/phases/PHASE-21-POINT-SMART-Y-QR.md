# Fase 21 · Cobro en mostrador con Point Smart y QR de cobro

> Estado: hecha en `develop` (3-dic-2026); falta la prueba con la terminal de Charly · Depende de: Fases 17 y 18 (cuenta de Mercado Pago por
> ubicación, intentos, webhook) · Rama: `develop` · Análisis:
> `/mnt/project-files/hoja-de-ruta/HOJA-DE-RUTA-IDEAS.md` (1.5) · Sale en la 1.9.0 (Fases 20 a 25 juntas)

## Por qué

Hoy el punto cobra con la terminal por su lado y luego registra el abono a mano: teclea el monto
dos veces y puede equivocarse. Charly ya tiene una **Point Smart 2**. Con la API de Orders de
Mercado Pago (modo punto de venta, "PDV") Runa manda el monto a la terminal, el cliente pasa su
tarjeta y el abono se registra solo, con su referencia. Y cuando el cliente está enfrente pero
prefiere pagar desde su teléfono, el enlace de pago se enseña como **QR** en la pantalla.

## Decisiones de la fase

- **D-21.1 · Sólo Point Smart.** La integración por API sólo existe para Point Smart (1 y 2). Point
  Air, Mini y Plus no se conectan a sistemas: la pantalla lo dice tal cual. Va detrás de la misma
  bandera piloto que el cobro en línea (`enableOnlinePayments`) y necesita la cuenta de Mercado Pago
  conectada en esa ubicación (Fase 18).
- **D-21.2 · Una terminal por ubicación.** `paymentTerminals/{locationId}` (`provider`,
  `terminalId`, `label`, `operatingMode`, `storeId`, `posId`, `linkedAt`, `linkedByName`). La lee
  quien tiene acceso a esa ubicación (para enseñar el botón); la escribe sólo el servidor. La liga el
  admin de **esa** ubicación (mismo criterio que conectar la cuenta, D-P3) desde Ajustes → Cobro.
  Desconectar la cuenta olvida la terminal.
- **D-21.3 · Activar el modo punto de venta desde Runa.** "Buscar terminales" lista las de la cuenta
  conectada (`GET /terminals/v1/list`). "Usar esta" la pone en modo PDV si hace falta
  (`PATCH /terminals/v1/setup`) y pide reiniciarla. Ligar la terminal a una sucursal y caja se hace
  en la app de Mercado Pago (la API no lo hace): si falta, el mensaje lo dice. Volver al modo normal
  se hace en la propia terminal; "Quitar terminal" en Runa sólo la olvida.
- **D-21.4 · Cobrar con terminal.** En la venta y la cotización con saldo: "Cobrar con terminal" por
  el saldo o menos (anticipo), mínimo $10 como en línea. `POST /api/payments/terminal` crea el
  intento (`channel: "point"`, 15 min) y la orden `type: "point"` con
  `external_reference = {wid}_{intento}` y `X-Idempotency-Key` = el intento. El documento guarda
  `pointCharge` (intento, orden, terminal, monto, estado, vence). Un cobro a la vez por documento;
  si la terminal ya tiene uno en cola, Mercado Pago contesta 409 y se dice "termina o cancela el que
  está en la terminal".
- **D-21.5 · Seguimiento.** El webhook de siempre (tema `order`) consulta la orden con el token de la
  ubicación y la aplica (D-18.4). Mientras, la pantalla dice "Cobra en la terminal…" y ofrece
  "Revisar" (consulta la orden ahora, por si el aviso tarda) y "Cancelar" (cancela en Mercado Pago,
  también si ya está en la terminal). `pointCharge.status`: `waiting`, `check_terminal` (la
  terminal pide algo), `approved`, `rejected`, `cancelled`, `expired`. Se queda el último resultado
  para enseñarlo.
- **D-21.6 · Cómo se asienta.** Igual que el cobro en línea (`applyPayment`, idempotente, valida
  cuenta y monto), pero como **Tarjeta** (o "En línea" si en la terminal pagaron con QR o saldo),
  `byName` "Mercado Pago Point" y referencia = la orden. Mismo aviso push, mismo estado del ticket,
  mismos avisos de pago de más o a algo cancelado.
- **D-21.7 · Desde la venta nueva.** Con terminal en la ubicación, la venta normal ofrece
  "Registrar y cobrar con terminal": registra la venta sin cobro y abre el cobro en la terminal en
  su detalle.
- **D-21.8 · QR de cobro.** "Mostrar QR" en el enlace de pago vigente: el cliente lo escanea con la
  cámara y paga en Mercado Pago desde su teléfono. Es el mismo enlace (no el QR fijo de caja de
  Mercado Pago, que pide sucursal y caja). Se dibuja con `qrcode` 1.5.4 (+ `@types/qrcode` 1.5.6),
  autorizada por Elias el 3-dic-2026 y cargada sólo al abrir el QR. Negro sobre blanco aunque la
  app esté en modo oscuro.
- **D-21.9 · Pruebas reales.** El simulador (D-18.6) también tiene terminal (`FAKE_POINT__0001`,
  aprueba al revisar). Antes de liberar: probar con la Point Smart 2 de Charly el modo PDV, un cobro,
  uno cancelado en la terminal, una tarjeta rechazada y si deja teclear otro monto. Mercado Pago
  pide un pago real con terminal para su revisión de calidad.

## Notas de implementación

- Modelo: `entities/payment/model/terminal.ts` (terminal, estados del cobro, etiquetas, método del
  abono). `pointChargeSchema` vive junto a `onlineCheckoutSchema` en `entities/sale`.
- Adaptador: `listTerminals`, `activateTerminal`, `createTerminalCharge`, `cancelTerminalCharge`
  (opcionales en `PaymentProvider`). `normalizeOrder` expone `providerStatus` para distinguir
  `at_terminal` de `action_required`.
- Servidor: `api/terminal.server.ts` (ligar, olvidar, cobrar, cancelar, `syncTerminalCharge`).
  `applyAndNotify` sincroniza `pointCharge` después de aplicar.
- Rutas: `/api/payments/terminals` (GET lista, POST liga, DELETE olvida) y
  `/api/payments/terminal` (POST cobra), `/terminal/cancel`, `/terminal/refresh`.
- UI: `TerminalCard` en Ajustes → Cobro, `TerminalChargeButton` en la venta y la cotización.

## Fuera de alcance

- Varias terminales por ubicación (se elige una; si Charly necesita dos, se hace después).
- Reembolsar desde Runa: es la 1.6.
- Imprimir el ticket de Runa en la terminal.
- Cobro con terminal desde el tablero de tickets y la venta rápida (se cobra desde la venta).

## Tareas atómicas

### 21.1 · Terminal por ubicación

- [x] Modelo de terminal y de `pointCharge`; reglas de `paymentTerminals` con su prueba.
- [x] Adaptador de Mercado Pago y simulador: listar y activar terminales.
- [x] `GET/POST/DELETE /api/payments/terminals` (admin de la ubicación) con pruebas.
- [x] Tarjeta "Terminal Point Smart" en Ajustes → Cobro.

### 21.2 · Cobrar con terminal

- [x] Crear la orden `point`, cancelarla y consultarla (adaptador y simulador).
- [x] `POST /api/payments/terminal`, `/cancel` y `/refresh` con pruebas.
- [x] El webhook asienta como Tarjeta y sincroniza `pointCharge`.
- [x] Botón y diálogo "Cobrar con terminal" en la venta y la cotización.
- [x] "Registrar y cobrar con terminal" en la venta normal.

### 21.3 · QR de cobro

- [x] OK de Elias a la librería (3-dic-2026).
- [x] "Mostrar QR" en el enlace de pago vigente y al generarlo.

### 21.4 · Cierre

- [x] Guía, `ARCHITECTURE.md` §5, `docs/PRUEBAS-MANUALES.md`, `docs/NOVEDADES.md`.
- [ ] Prueba con la Point Smart 2 de Charly (Elias).
- [ ] Release y `firebase deploy --only firestore` (Elias).
