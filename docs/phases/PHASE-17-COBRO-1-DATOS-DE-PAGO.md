# Fase 17 · Cobro 1: datos de pago y referencia en pagos

> Estado: **implementada en `develop` (1-dic-2026), espera pruebas de Elias** · Depende de: Fases 7, 8 y 12 · Rama: `develop` ·
> Análisis: `docs/ANALISIS-PASARELA-PAGOS.md` (nivel 1, §5, §9.6 y §10) · Siguiente: Fase 18

## Por qué

Hoy el cliente pide en la tienda y el punto le cobra "por fuera" sin que Runa Stock ayude. Esta fase
da el escalón gratis y sin riesgo: cada ubicación publica **sus** datos de pago (CLABE, beneficiario,
link propio) y el cliente los ve en el seguimiento cuando el punto ya confirmó el pedido. El punto
registra el abono a mano, ahora con una **referencia** (folio de la terminal o del banco) que también
sirve para las ventas en mostrador con la terminal de Mercado Pago de Charly. Runa Stock no recibe ni
verifica dinero. Sale global: es sólo información.

## Decisiones de la fase

- **D-17.1 · Dónde viven los datos.** `workspaces/{wid}/paymentDetails/{locationId}`, un documento
  por ubicación. No en `storefronts`, que lee toda la gente de la ubicación y el servidor rehace.
  Campos: `enabled`, `holder` (beneficiario), `bank`, `clabe`, `cardNumber` (opcional, para depósito
  en tienda de conveniencia), `payLinkUrl` (opcional, sólo `https://`), `instructions` (≤ 300),
  `updatedAt`, `updatedByName`.
- **D-17.2 · Quién los escribe (D-P3).** El admin **de esa ubicación**, mismo patrón que
  `pdfSettings/{branchId}` (1.1.6): en un punto, sólo su admin por acceso, ni el dueño ni el admin de
  la principal; en `main`, el admin de la principal. **Cambio al implementar (1-dic-2026):** se
  escribe por `POST /api/payment-details` (Admin SDK) y no desde el cliente, por dos razones: la
  CLABE se revisa con su dígito verificador también en el servidor (la regla sólo podía ver
  longitud), y el mismo lote escribe `paymentStatus/{locationId}` (`enabled`), que es lo único que
  lee el dueño en un punto ajeno (D-17.3) sin poder leer la CLABE. Ambas colecciones quedan
  `write: false`.
- **D-17.3 · Quién los ve en el panel.** La gente de esa ubicación (para dictarlos por teléfono). El
  dueño, en un punto ajeno, sólo ve "Datos de pago: sí/no" (D-P7), sin CLABE.
- **D-17.4 · Cuándo los ve el cliente.** En el seguimiento (`/{slug}/pedido/{ticketId}`) sólo si:
  la bandera está encendida, la ubicación los tiene `enabled`, el ticket está ligado a una venta o
  cotización con **saldo > 0** y no está cancelado. Antes de confirmar no se muestran: no se cobra lo
  que el punto no ha revisado (D-P2, "al confirmar"). Se muestra el saldo, no el total orientativo.
- **D-17.5 · Validación de CLABE.** 18 dígitos con dígito verificador (pesos 3-7-1, módulo 10). Una
  CLABE mal escrita es dinero que se va a otro lado: se rechaza al guardar, en el cliente y en la
  regla (longitud y dígitos; el verificador en el cliente y en la prueba unitaria).
- **D-17.6 · Sin correo nuevo.** El punto comparte los datos con un botón "Compartir datos de pago"
  (WhatsApp o copiar) desde el ticket, con monto, datos y el enlace al seguimiento. Los correos de
  F2-7 (pedido, listo, cancelado) no cambian.
- **D-17.7 · "Marcar pagado" = abono a la venta o cotización** por las rutas que ya existen
  (`/api/sales/{id}/payments`, `/api/quotations/{id}/payments`). No hay un libro de pagos aparte.
- **D-17.8 · Referencia en pagos.** `reference: string | null` (≤ 80, recortada, vacía = `null`) en
  `salePaymentSchema` y en los pagos de cotización. Se captura al vender, al abonar y al registrar
  un pago de cotización. Opcional siempre. Se ve en el detalle, en los PDF de venta y cotización y
  entra a la búsqueda de ventas.
- **D-17.9 · Bandera `enablePaymentDetails`.** Nueva en `FEATURE_FLAG_KEYS`, **nace encendida**,
  ajustable por bodega (sólo apagar, D-15.4). Apagada: no hay pestaña Cobro ni datos en el
  seguimiento; la referencia en pagos **no** depende de ella (es de ventas).
- **D-17.10 · Términos.** Cláusula nueva: los datos de pago los publica cada ubicación bajo su
  responsabilidad; Runa Stock no recibe, no retiene y no verifica pagos; aclaraciones y
  reembolsos son entre la ubicación y su cliente. Sube `LEGAL_TERMS_VERSION` (todos re-aceptan).

## Fuera de alcance

- Mercado Pago, cobro en línea, webhooks, piloto por bodega: Fase 18.
- Envíos (pestaña Entrega): Fase 18.4.
- Subir comprobantes al sistema: `storage.rules` sigue cerrado y no hace falta (el comprobante se
  manda por WhatsApp; lo que cuenta es el depósito en el banco).

## Tareas atómicas

### 1. Datos, reglas y servidor

- [x] `entities/sale`: `reference` en `salePaymentSchema`, en `saleInputSchema` (pago al vender) y en
      el cuerpo de `/api/sales/{id}/payments`; `addSalePayment` y la creación de venta lo guardan.
      Ventas viejas sin el campo se leen como `null` (`.default(null)`).
- [x] `entities/quotation`: `reference` en sus pagos y en `quotationPaymentInputSchema`; al aprobar,
      la referencia pasa con el pago a la venta.
- [x] `entities/payment-details` (nuevo slice): esquema Zod, `isValidClabe`, `maskClabe` para el
      panel del dueño, API de cliente (`savePaymentDetails`) y lector de servidor en `server.ts`
      (Admin SDK, FIX-2018) para el seguimiento.
- [x] `firestore.rules`: `paymentDetails/{locationId}` (y `paymentStatus`) con escritura del admin de esa ubicación
      (punto: `!isOwner` salvo acceso propio, `roleAt == 'admin'`, el punto existe; `main`:
      `isMainAdmin`), llaves con `hasOnly`, tamaños, `clabe` de 18 dígitos, `payLinkUrl` que empiece
      con `https://`; lectura de la gente de esa ubicación; nada de borrar.
- [x] `entities/feature-flags`: `enablePaymentDetails` en llaves, default `true`, meta (etiqueta y
      descripción) y la regla de `appConfig/featureFlags` (`hasOnly`).
- [x] Seguimiento público: el loader de `/{slug}/pedido/{ticketId}` lee la venta o cotización ligada
      (saldo) y `paymentDetails` de su ubicación con Admin SDK y aplica D-17.4.
- [x] `legal-content.ts`: cláusula D-17.10 en términos; `LEGAL_TERMS_VERSION` nueva.

### 2. Entidades y features (FSD)

- [x] `features/payment-details`: formulario de datos de pago (con la validación de CLABE en vivo y
      aviso "revisa la CLABE: un dígito mal y el dinero se va a otra cuenta").
- [x] `features/storefront` (o `features/tickets`): acción "Compartir datos de pago" (WhatsApp y
      copiar) con folio, saldo, datos y enlace al seguimiento; reusar `OrderShareActions`.
- [x] Campo "Referencia (opcional)" en los diálogos de cobro de venta rápida, venta normal, abono y
      pago de cotización, visible cuando el método es tarjeta, transferencia u otro (ayuda: "Folio u
      operación de la terminal o del banco").

### 3. UI

- [x] Ajustes → Tienda: pestaña **Cobro** (por ahora sólo "Datos de pago" con su interruptor; queda
      lista para sumar Mercado Pago en la Fase 18). El dueño en un punto ajeno ve sólo "sí/no".
- [x] Tablero de tickets: chip "Por cobrar $X" o "Pagado" cuando el ticket tiene venta o
      cotización ligada; botón "Compartir datos de pago" si la ubicación los tiene.
- [x] Seguimiento: tarjeta "Cómo pagar" (monto, beneficiario, banco, CLABE con botón copiar,
      tarjeta si hay, link si hay, instrucciones y "usa el folio T-XXXX como concepto"). Al quedar el
      saldo en 0: "Pagado".
- [x] Detalle de venta y PDF: referencia junto a cada pago. Búsqueda de ventas por referencia.
- [x] Guía: módulo **"Datos de pago"** (§9.6 del análisis): qué ve el cliente y cuándo, **revisar el
      depósito en el banco antes de registrar el pago (los comprobantes se falsifican)**, la
      referencia para cruzar, reembolsos y aclaraciones por fuera, y que Runa Stock no verifica nada.
      Capturas desde `seed:presentacion`.
- [x] Tokens de `DESIGN_SYSTEM.md`; cero literales `zinc-*`/`slate-*`; montos, CLABE y folios en
      Geist Mono; animaciones con spring; móvil primero (el punto lo usa desde el teléfono).

### 4. Pruebas

- [x] Unitarias: `isValidClabe` (válidas, verificador malo, longitud), esquemas con `reference`,
      regla D-17.4 del seguimiento como función pura.
- [x] `tests/firestore-rules/payment-details.test.ts`: admin del punto escribe; dueño, admin de la
      principal (sin acceso al punto), ventas y otra bodega no; `main` sólo su admin; CLABE de 17
      dígitos y link `http://` rechazados; nadie borra.
- [x] `tests/server-routes/`: abono con `reference` de 81 caracteres → 400; referencia guardada en
      venta y al aprobar cotización; seguimiento sin datos cuando el ticket no tiene saldo o la
      bandera está apagada.
- [x] `seed:presentacion`: datos de pago en la principal y en dos puntos, ventas con referencia.

### 5. Cierre

- [x] `npm run build` · `npm run lint` (techo 0) · `npm run format:check` · `npm run test` ·
      `npm run test:rules` — los corre Elias.
- [x] `ARCHITECTURE.md` §5 (reglas abiertas: `paymentDetails`) y `CLAUDE.md` al día.
- [x] Sección de la fase en `docs/PRUEBAS-MANUALES.md`.
- [x] Commit `feat(fase-17): datos de pago por ubicación y referencia en pagos` en `develop`.
- [ ] Queda abierto y es del titular: probar, desplegar `firestore.rules` y liberar (release con
      bump). Sin variables de entorno nuevas.

## Registro de ejecución (1-dic-2026)

- Hecho: todo lo de arriba salvo lo que es del titular. Variantes respecto al plan:
  - D-17.2 por ruta `/api/payment-details` (ver arriba). Las reglas dejan `paymentDetails` y
    `paymentStatus` en `write: false`; la prueba de reglas revisa lecturas y que nadie escriba ni
    borre. La CLABE de 17 dígitos y el link `http://` se prueban en
    `tests/server-routes/payment-details.test.ts` (400).
  - "Cómo pagar" muestra la cotización enviada o aprobada (no el borrador: el punto aún no la
    revisa). Con saldo 0 muestra "Pagado" aunque los datos estén apagados (es información cierta).
  - La pestaña Cobro sigue a la tienda (misma gente: admin y ventas) y pide `enableStorefronts` y
    `enablePaymentDetails`.
  - La guía no trae captura nueva todavía: falta correr `npm run capture:guide` con el seed.
- Validación en la nube: `build` (con config pública de relleno, no hay `.env.local`), `lint` (0),
  `format:check`, `test` (578) y `test:rules`: Firestore en verde; fallan 4 pruebas de
  `tests/storage-rules/products.test.ts` también sin estos cambios (entorno de la nube), Elias las
  corre en su máquina.
