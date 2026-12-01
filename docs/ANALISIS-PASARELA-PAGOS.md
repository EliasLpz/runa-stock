# Pasarela de pagos en la tienda: análisis y recomendación

> **Estado (1-dic-2026):** sólo análisis, guardado para implementarlo cuando un cliente lo pida.
> Sin código ni commits de producto. Análisis sobre `develop` (1.2.5, `da26e96`). Decisiones
> abiertas al final (§9).

**Pedido de Elias:** cobrar en línea desde la tienda sin repetir lo de Runa Forge. Cada ubicación
(la bodega y cada punto) recibe su propio dinero; Charly con 5 puntos serían 6 cuentas. Es opcional:
quien no lo active sigue con trato directo. Elias sólo da la conexión; reembolsos, impuestos y
contracargos son de cada quien. Configurarlo tiene que ser lo más fácil posible del lado del cliente.

---

## 0. Resumen

1. **En Stripe, lo que se pedía no existe.** "Express" y "sin riesgo para la plataforma" se
   excluyen por definición: con Express la plataforma paga las comisiones **y** responde por las
   pérdidas. La única fila donde Stripe asume todo es Standard, que es una cuenta de Stripe completa
   con su alta (RFC exacto, CLABE, sitio web, domicilio, descripción del negocio, verificación). Lo
   tedioso de Runa Forge no era la pantalla: era el alta. El onboarding embebido no lo quita.
2. **Recomendación: Mercado Pago conectado por OAuth, por ubicación**, sin comisión de plataforma.
   Conectar es "Iniciar sesión con Mercado Pago → Autorizar" (un minuto si ya tiene cuenta, y casi
   todo comerciante en México ya la tiene por Mercado Libre). El cobro se crea con el token de esa
   cuenta, así que el dinero cae directo en ella; Mercado Pago le cobra su comisión a ella, y
   reembolsos y contracargos se atienden en su cuenta. Runa Stock nunca toca el dinero.
3. **Una cuenta por ubicación es el máximo, no la obligación.** El diseño permite que varias
   ubicaciones usen la misma cuenta (si Charly es dueño de 3 puntos, los conecta a su misma cuenta
   y el pedido lleva de qué punto es). Así "6 cuentas" sólo pasa cuando de verdad son 6 dueños.
4. **Antes de eso, un escalón gratis: "Datos de pago" por ubicación** (CLABE, beneficiario y, si
   quiere, su propio link de pago de Mercado Pago, Clip o Stripe). Se muestran en el seguimiento del
   pedido y el punto marca "Pagado" a mano. Cero integración, cero comisión de Runa Stock, cero
   riesgo. Cubre a quien no quiere conectar nada.
5. **Cobrar cuando el punto confirma, no al pedir.** Hoy el ticket se levanta con precios
   orientativos y sin apartar existencia. Si se cobra al pedir, cada pieza que ya no esté es un
   reembolso. Si se cobra cuando el punto confirma (pasa a "Preparando"), se cobra lo que de verdad
   hay y al precio final.
6. Sin dependencias nuevas: la API de Mercado Pago es REST (`fetch`) y el cifrado de tokens sale de
   `node:crypto`. Sin Cloud Functions: el webhook es una ruta `/api`.

---

## 1. Qué pasó en Runa Forge (con evidencia)

Revisado en `F:\Develop\Personal\Projects\RunaForge\runa-forge` (develop, 2.20.0): fases
`PHASE-60.2`, `PHASE-60.4`, fixes `FIX-1944`, `FIX-2133` y `FIX-2301`, y
`src/app/api/stripe/connect/onboard/route.ts`.

| Fecha       | Qué se hizo                                                                                                        | Resultado                                                                                                                                                              |
| ----------- | ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 22-ago-2026 | Fase 60.2: Express con `losses.payments = "stripe"` y `fees.payer = "account"`                                     | Error de investigación: esa combinación nunca existió para Express. `accounts.create` fallaba el 100 % (nadie lo probó con la API real hasta que un usuario dio clic). |
| 30-ago-2026 | FIX-2301: migrar a Accounts v2 (v1 cerrado a integraciones nuevas) y dejar `application/application`               | Funciona, pero **Runa Forge paga las comisiones y absorbe contracargos y saldos negativos** de cada taller.                                                            |
| 6-sep-2026  | FIX-1944: "Your account must be activated in order to create accounts"                                             | La cuenta que faltaba activar era la de la **plataforma**, no la del taller.                                                                                           |
| 6-sep-2026  | FIX-2133: intentar `express + application + stripe` y luego `express + stripe + stripe`                            | Ambos rechazados (`account_controller_unsupported_configuration`, `req_v2wiLVuUjQIBEcDr2`, `req_v272iuI538RhwzXut`).                                                   |
| 6-sep-2026  | `ab44c76`: la cuenta pasa a **Standard** (`dashboard: full`, `fees_collector: stripe`, `losses_collector: stripe`) | Funciona y deja a Runa Forge fuera del riesgo, pero cada taller hace el alta completa de Stripe.                                                                       |

La matriz que Stripe hace cumplir, comprobada a base de rechazos (FIX-2133):

| Producto     | `dashboard` | Comisiones      | Pérdidas (contracargos, saldo negativo) |
| ------------ | ----------- | --------------- | --------------------------------------- |
| **Standard** | `full`      | Stripe → taller | Stripe → taller                         |
| Express      | `express`   | **plataforma**  | **plataforma**                          |
| Custom       | `none`      | **plataforma**  | **plataforma**                          |

**Las tres lecciones para Runa Stock:**

1. Express **es** la fila donde la plataforma responde. No es un trámite simplificado "con
   responsabilidad del vendedor". Lo que se quería (fácil + sin riesgo) no es una opción de Stripe.
2. Lo tedioso de Standard es el KYC de Stripe por cada cuenta (en México: RFC que coincida
   exacto con el nombre legal, tipo de persona, CLABE en MXN, domicilio comercial, teléfono, sitio
   web o red social, descripción del negocio, datos del representante, verificación). Con 6
   ubicaciones son 6 altas, cada una con revisión de días. El onboarding embebido de Stripe
   (`@stripe/connect-js`, dependencia nueva) acepta cuentas `full`, pero sólo cambia **dónde** se
   llenan esos datos, no cuántos son.
3. La que ya anotó la FIX-2133: **decidir primero el modelo de negocio y luego el proveedor**, no
   acomodar el modelo al código o al proveedor. Aquí el modelo es: Runa Stock no cobra comisión, no
   toca el dinero y no responde por nada. Con eso fijo, el criterio que decide es la facilidad de
   alta.

---

## 2. Cómo funciona hoy la tienda (lo que hay que tocar)

- `storefronts/{wid}__{loc}`: tienda por ubicación (la bodega principal y cada punto). La escribe
  `/api/storefront`; las páginas públicas la leen con Admin SDK.
- `workspaces/{wid}/tickets/{id}`: el cliente lo crea **anónimo desde el cliente** (regla
  `isValidNewTicket`), con `lines[].priceCents` "orientativo: la venta se cobra aparte" y
  `totalCents` calculado en el navegador. Estados `new → in_progress → ready → delivered |
cancelled`. Entregar exige una venta ligada (`saleId`), que es la que descuenta.
- Seguimiento público en `/{slug}/pedido/{ticketId}`.
- Ventas: `payments[]` con `method ∈ cash | card | transfer | other`.
- No hay apartado de existencias: el ticket no reserva nada.

Consecuencias para cobrar en línea:

- **El monto no puede salir del navegador.** El cobro lo arma el servidor con precios de
  `publicListings` o con la cantidad que el punto confirme, nunca con `totalCents` del ticket.
- **El ticket no reserva existencia.** Cobrar al pedir obliga a reembolsar lo que ya no esté (y la
  comisión de Mercado Pago de ese cobro no se recupera en todos los casos). De ahí la recomendación
  de cobrar al confirmar (§6.3).

---

## 3. Opciones evaluadas

Criterios de Elias: alta fácil para cada ubicación, impuestos/CFDI/reembolsos/contracargos fuera de
Elias, costo, varias cuentas por bodega, integración con Firebase sin dependencias pesadas.

| Opción                                                                 | Alta de cada ubicación                                                               | ¿Quién responde por reembolsos y contracargos?             | Costo por cobro (tarjeta, sin IVA)                                             | Varias cuentas por bodega                          | Integración                                                                                                             | Veredicto                                                        |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------- | ------------------------------------------------------------------------------ | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| **Stripe Connect Express** (o `controller` con plataforma responsable) | Ligera (Stripe pide menos)                                                           | **Elias** (comisiones y pérdidas)                          | Stripe MX ~3.6 % + $3 MXN (de memoria, verificar)                              | Sí                                                 | SDK `stripe` o REST                                                                                                     | **Descartada**: es justo lo que no se quiere.                    |
| **Stripe Connect Standard**                                            | **Pesada**: alta completa de Stripe por cuenta, revisión de días                     | La ubicación (Stripe le cobra a ella)                      | Igual que arriba                                                               | Sí, pero 6 altas completas                         | REST + Account Links (o `@stripe/connect-js` embebido, dep nueva)                                                       | Funciona, es lo de Runa Forge. Sólo si un cliente ya usa Stripe. |
| **Mercado Pago OAuth** (Checkout Pro con el token del vendedor)        | **Ligera**: iniciar sesión en Mercado Pago y "Autorizar". Requiere cuenta verificada | La ubicación (Mercado Pago le cobra y le descuenta a ella) | 3.49 % + $4 (al instante), 3.19 % (7 a 14 días), 2.95 % (30 días); OXXO 3.79 % | Sí, y una cuenta puede servir a varias ubicaciones | REST con `fetch`, webhook en `/api`, sin SDK                                                                            | **Recomendada**                                                  |
| Mercado Pago "pega tu access token"                                    | Media (entrar al panel de desarrolladores y copiar una credencial)                   | La ubicación                                               | Igual que arriba                                                               | Sí                                                 | Igual, pero Runa Stock guarda la credencial maestra de cada cuenta                                                      | Descartada: inseguro y confuso para un comerciante.              |
| **Conekta**                                                            | Alta de comercio con contrato y revisión                                             | La ubicación                                               | Desde 3.4 % + $3 (plan pymes, según QUASA 15-nov-2026)                         | Sólo si cada una da su llave privada               | Llave privada por comercio; no hay modelo de cuentas conectadas para terceros (sólo dispersiones desde el saldo propio) | Descartada para varios dueños.                                   |
| **OpenPay (BBVA)**                                                     | Alta de comercio con revisión                                                        | La ubicación                                               | 2.9 % + $2.50 (tabla publicada, según QUASA)                                   | Sólo si cada una da su llave privada               | Igual que Conekta; no se encontró modo plataforma                                                                       | Descartada para varios dueños.                                   |
| **Clip**                                                               | Fácil si ya tiene terminal Clip                                                      | La ubicación                                               | No verificado                                                                  | Sólo si cada una da su llave                       | API con autenticación Basic por comercio; no se encontró modo plataforma (fuente secundaria)                            | Sirve como **link manual** (§5), no como integración.            |
| **Datos de pago manuales** (CLABE + link propio)                       | **Ninguna**: escribe su CLABE o pega su link                                         | La ubicación (Runa Stock ni se entera del dinero)          | SPEI gratis; el link, lo que cobre su proveedor                                | Sí                                                 | Un campo de texto por tienda                                                                                            | **Recomendada como primer escalón**                              |

Fuentes: documentación de desarrolladores de Mercado Pago México (marketplace, OAuth, renovación,
contracargos) y páginas de Checkout Pro y Link de pago leídas el 1-dic-2026; soporte de Stripe
("Required information to open your Stripe account in Mexico") y docs de onboarding embebido;
QUASA (15-nov-2026) para Conekta y OpenPay; Jentic para Clip y Conekta (resúmenes de terceros). Las
tarifas cambian y Mercado Pago puede asignar otra tras evaluar la cuenta: cada ubicación ve la suya
en su cuenta.

### 3.1 Por qué Mercado Pago gana aquí

- **El alta ya la hicieron.** El cliente típico de Charly o Héctor ya vende o compra en Mercado
  Libre y tiene su cuenta verificada. Conectar es OAuth: se manda a
  `auth.mercadopago.com/authorization`, inicia sesión, autoriza, vuelve. Comparable a "Iniciar
  sesión con Google". Con Stripe Standard, cada una empieza desde cero.
- **El dinero nunca pasa por Elias.** El cobro se crea con el `access_token` del vendedor: es un
  pago normal en **su** cuenta. Sin `marketplace_fee` no hay reparto: Mercado Pago descuenta su
  comisión al vendedor y el resto queda en su saldo. Reembolsos: el vendedor los hace en su cuenta.
  Contracargos: se descuentan del vendedor si los pierde, y él sube su evidencia.
- **Medios de pago de México:** tarjeta de crédito y débito, saldo de Mercado Pago, SPEI, OXXO y
  otros comercios, Mercado Crédito y meses (con sobretasa que paga el vendedor).
- **Integración ligera:** REST con `fetch` desde rutas `/api` (Admin SDK para Firestore), webhook en
  una ruta, tokens cifrados con `node:crypto`. Ni SDK de Mercado Pago ni Cloud Functions.

### 3.2 Lo que Mercado Pago tiene en contra (y cómo se cubre)

| Punto                                                                                                                                                                    | Cómo se cubre                                                                                                                                                                                                                       |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| El `access_token` dura 180 días. Se renueva con `refresh_token` sólo si se pidió `offline_access`, y cada renovación **rota** el `refresh_token`.                        | Pedir `offline_access`. Renovar en el momento de usarlo si vence en menos de 30 días y guardar el par nuevo en la misma transacción. Si la renovación falla, la cuenta pasa a "Reconectar" y la tienda vuelve a trato directo sola. |
| Sin Cloud Functions no hay cron para renovar.                                                                                                                            | Renovación perezosa (al crear un cobro y al abrir Ajustes → Tienda). Si una ubicación no cobra en 180 días, le toca reconectar: es un clic.                                                                                         |
| La documentación tiene inconsistencias (ejemplo de `/oauth/token` con `grant_type: client_credentials` junto a `code`; renovación que dice mandar `authorization_code`). | Probar todo en sandbox con usuarios de prueba antes de escribir la fase. Anotar en la fase lo que se comprobó, como FIX-2133.                                                                                                       |
| Cuentas recién creadas pueden recibir el dinero a 7 días al principio.                                                                                                   | Es del vendedor con Mercado Pago. Se dice en la pantalla de conectar.                                                                                                                                                               |
| Para el modelo de marketplace (con reparto) Mercado Pago pide al vendedor cuenta con identidad verificada (KYC nivel 6).                                                 | Aplica al reparto; sin `marketplace_fee` es un cobro normal en su cuenta. Aun así, la pantalla dice "tu cuenta debe estar verificada" y el error de Mercado Pago se traduce.                                                        |
| El `redirect_uri` de OAuth debe ser estático y estar registrado en la aplicación.                                                                                        | Un solo callback en el dominio de la plataforma (`NEXT_PUBLIC_APP_URL`). Si el panel se abrió en un dominio propio, el `state` guarda a dónde volver y se valida contra `domains/{host}`.                                           |

---

## 4. Impuestos, CFDI y responsabilidad: por qué "comisión cero" no es sólo comercial

Esto se tiene que confirmar con el contador de Elias; aquí sólo va el razonamiento de diseño.

- **CFDI de la venta:** lo emite el vendedor (la bodega o el punto) a su cliente, como hoy. Mercado
  Pago le factura a él sus comisiones. Runa Stock no emite nada por esas ventas.
- **Retenciones de plataformas digitales** (LISR 113-A a 113-C, LIVA 18-J): están pensadas para
  quien intermedia **y cobra** la contraprestación por cuenta del vendedor. El diseño deja a Runa
  Stock fuera de ese supuesto a propósito: el cobro se crea en la cuenta del vendedor, el dinero
  nunca entra a una cuenta de Elias y Runa Stock no cobra comisión por venta. Elias sigue cobrando
  sólo la suscripción, por fuera.
- **Por eso la comisión de plataforma se queda en 0 y no se manda `marketplace_fee`.** Cobrar un
  porcentaje por venta (aunque sea chico) hace que Runa Stock participe del cobro, puede activar esas
  obligaciones y, en el modelo de reparto de Mercado Pago, hace que un reembolso también salga
  proporcionalmente de la cuenta de la plataforma. Si algún día se quiere cobrar por venta, es una
  decisión aparte, con contador y con su propia cola legal.
- **Términos y aviso de privacidad** (Fase de legales): Runa Stock no es parte de la compraventa,
  no recibe ni retiene el dinero, cada vendedor responde por reembolsos, contracargos, garantías y
  facturación; Mercado Pago es un tercero con sus propios términos. El aviso de privacidad suma que
  se guarda la vinculación con Mercado Pago (id de usuario, correo, token cifrado). Sube
  `LEGAL_TERMS_VERSION`.

---

## 5. Escalera recomendada

Cada escalón es opcional por ubicación. Sin configurar nada, la tienda funciona como hoy.

| Nivel | Nombre en la UI                     | Qué hace                                                                                                                                                                                                             | Costo para Runa Stock  |
| ----- | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| 0     | Trato directo (hoy)                 | El cliente pide, el punto le escribe y cobran como acuerden.                                                                                                                                                         | Nada                   |
| 1     | **Datos de pago**                   | La ubicación escribe CLABE, beneficiario, banco y, opcional, su link de pago (Mercado Pago, Clip, Stripe…). Se muestran en el seguimiento cuando el punto confirma. El punto marca "Pagado" a mano.                  | Un campo y un botón    |
| 2     | **Cobro en línea con Mercado Pago** | La ubicación conecta su cuenta. Al confirmar el pedido se genera el cobro por el monto final; el cliente paga desde el seguimiento (o del enlace que le llega por WhatsApp); el webhook marca el ticket como pagado. | Rutas `/api` + webhook |

El nivel 1 se puede hacer ya y por sí solo. El nivel 2 se implementa cuando un cliente lo pida.
Stripe Standard queda como posible nivel 2 alterno sólo si un cliente ya opera en Stripe (mismo
diseño, otro `provider`).

---

## 6. Diseño de alto nivel (nivel 2, Mercado Pago)

### 6.1 Modelo de datos

```
workspaces/{wid}/paymentAccounts/{accountId}          ← lo ve la gente con permiso, lo escribe sólo el servidor
  provider: "mercadopago"
  mpUserId: string                                     ← user_id de la respuesta de /oauth/token
  label: string                                        ← "MP de Charly", "MP Punto Centro" (editable)
  ownerLocationId: string                              ← quién la conectó (main o un punto)
  status: "active" | "needs_reconnect" | "revoked"
  liveMode: boolean
  tokenExpiresAt: number
  connectedBy, connectedByName, connectedAt, updatedAt
  archivedAt: number | null                            ← desconectar archiva, no borra

paymentSecrets/{wid}__{accountId}                     ← allow read, write: if false
  accessTokenEnc, refreshTokenEnc                      ← AES-256-GCM con PAYMENTS_TOKEN_KEY (node:crypto)
  keyVersion: number                                   ← para rotar la llave

oauthStates/{nonce}                                    ← allow read, write: if false
  wid, locationId, uid, codeVerifier (PKCE), returnTo, expiresAt (10 min), usedAt

storefronts/{wid}__{loc}.payments                      ← lo escribe /api/storefront
  mode: "direct" | "manual" | "online"
  manual: { holder, bank, clabe, payLinkUrl, note } | null
  accountId: string | null                             ← cuenta propia o una compartida de la bodega
  collectAt: "on_confirm" | "on_order"                 ← D-P2; por omisión on_confirm

workspaces/{wid}/tickets/{id}.payment                  ← sólo servidor (la regla de update ya limita las llaves)
  status: "none" | "awaiting" | "pending" | "paid" | "refunded" | "charged_back" | "cancelled"
  mode: "manual" | "online"
  accountId, provider
  amountCents: number                                  ← lo que se cobró, calculado en el servidor
  preferenceId, checkoutUrl, expiresAt
  paymentId, method ("credit_card", "debit_card", "account_money", "ticket", "bank_transfer"…)
  paidAt, markedByName (manual)

workspaces/{wid}/paymentEvents/{provider}_{paymentId}_{status}   ← bitácora e idempotencia del webhook
```

Notas:

- **Cuenta compartida:** `storefronts.payments.accountId` puede apuntar a cualquier cuenta activa
  de la bodega. Elegir una cuenta que conectó otra ubicación lo puede hacer sólo el admin de la
  principal (el dinero va a otro lado; regla gemela en `/api/storefront`). Un punto sólo puede
  elegir la suya.
- **Quién conecta:** admin de esa ubicación o admin de la principal. Lo de servidor se valida en la
  ruta, igual que hoy `/api/storefront`.
- **Los secretos nunca viajan al cliente** ni se guardan en `workspaces/**`, que tiene lectores. Un
  documento aparte con `if false` y cifrado: si alguien exporta la base, los tokens no sirven sin
  la llave.
- **Ventas:** `PAYMENT_METHODS` suma `online` ("En línea"). Al vender un ticket pagado, el pago de
  la venta se precarga con `method: "online"` y el monto cobrado; si la venta sale distinta a lo
  cobrado, se avisa y no se bloquea (la diferencia la arregla el punto con su cliente).
- **Feature flag** `enableOnlinePayments` (global y por bodega, Fase 15), apagado por omisión. El
  apagado global gana (D-15.4). El nivel 1 puede ir con su propio flag o sin él.

### 6.2 Rutas `/api` (Admin SDK, regla FIX-2018)

| Ruta                                                  | Quién                       | Qué hace                                                                                                                                                                                                                                                                                                                                                    |
| ----------------------------------------------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/payments/mp/connect`                       | admin de la ubicación       | Crea `oauthStates/{nonce}` con PKCE (S256) y devuelve la URL `auth.mercadopago.com/authorization?client_id&response_type=code&platform_id=mp&state&redirect_uri&code_challenge&code_challenge_method=S256`.                                                                                                                                                 |
| `GET /api/payments/mp/callback`                       | Mercado Pago redirige       | Valida `state` (existe, no usado, no vencido), cambia `code` por tokens en `/oauth/token` (vale 10 min), cifra y guarda, crea `paymentAccounts`, liga la tienda si venía de ahí, redirige a `returnTo`. Si el `mpUserId` ya está conectado en la bodega, reutiliza la cuenta.                                                                               |
| `POST /api/payments/mp/disconnect`                    | admin                       | Archiva la cuenta, borra los secretos, pasa a `direct` las tiendas que la usaban.                                                                                                                                                                                                                                                                           |
| `POST /api/tickets/{id}/payment`                      | quien vende en la ubicación | Nivel 2: renueva el token si hace falta, calcula el monto en el servidor, crea la preferencia con el token del vendedor y guarda `payment`. Nivel 1: `{ action: "mark_paid" }` con método y monto.                                                                                                                                                          |
| `POST /api/payments/mp/webhook?a={accountId}&w={wid}` | Mercado Pago                | Contesta 200 rápido. **No confía en el cuerpo**: con `data.id` consulta `GET /v1/payments/{id}` con el token de esa cuenta, comprueba `external_reference`, `collector_id == mpUserId` y monto, y en transacción actualiza `ticket.payment` y escribe `paymentEvents` (idempotente). Valida `x-signature` si la aplicación tiene clave secreta de webhooks. |
| `POST /api/tickets/{id}/cancel` (existente)           | —                           | Si el ticket tiene un cobro `pending`, lo marca `cancelled` (la preferencia se deja vencer). Si ya está `paid`, no se cancela sin antes registrar que el vendedor reembolsó en su cuenta.                                                                                                                                                                   |

La preferencia lleva:

```
items: [{ title: "Pedido T-ABC123 · {Tienda}", quantity: 1, unit_price: amountCents / 100, currency_id: "MXN" }]
external_reference: "{wid}:{ticketId}"
notification_url: "{APP_URL}/api/payments/mp/webhook?a={accountId}&w={wid}"
back_urls: success|pending|failure → "{origen de la tienda}/pedido/{ticketId}"
auto_return: "approved"
expires: true, expiration_date_to: ahora + 48 h
statement_descriptor: nombre corto de la tienda
payer: { name, phone, email } del ticket si existe
(sin marketplace_fee)
```

Un solo concepto con el folio en vez de las líneas: el detalle ya está en el pedido, y así el
monto confirmado por el punto (con descuentos o piezas quitadas) no tiene que cuadrar línea por
línea.

### 6.3 Flujo del pedido (por omisión, cobro al confirmar)

```
Cliente                       Runa Stock (servidor)                 Punto                      Mercado Pago
  │ pide en la tienda ──────────▶ ticket new (como hoy)
  │                                                              ◀── ve el ticket, revisa existencia
  │                                                                  "Confirmar y cobrar" (monto final)
  │                              POST /tickets/{id}/payment ◀────────┘
  │                              preferencia con token del punto ─────────────────────────────▶
  │                              ticket.payment = pending, ticket in_progress
  │ ◀── seguimiento muestra "Pagar $X" (y el punto le manda el enlace por WhatsApp)
  │ paga en Checkout Pro ──────────────────────────────────────────────────────────────────────▶ cobra en la cuenta del punto
  │ ◀── vuelve a /pedido/{id}                                                                  │
  │                              webhook ◀───────────────────────────────────────────────────────┘
  │                              GET /v1/payments/{id} (token del punto) → paid
  │                              ticket.payment = paid, aviso push al punto, correo al cliente si dejó
  │                                                              ◀── "Pagado" en el tablero
  │                                                                  entrega: venta con method online
```

Con `collectAt: "on_order"` (decisión del punto, D-P2): el ticket se crea **por el servidor**
(`POST /api/storefront/order`), que calcula el monto con `publicListings`, y el cliente pasa directo
a pagar. Si algo ya no está, el punto reembolsa desde su cuenta. Por eso no es la opción por omisión.

Nivel 1 usa el mismo flujo sin Mercado Pago: al confirmar, el seguimiento muestra los datos de pago
(CLABE, beneficiario, link) y el monto; el punto marca "Pagado" a mano cuando ve el dinero.

### 6.4 Reglas y pruebas

- `firestore.rules`: `paymentAccounts` lectura para quien administra la bodega o la ubicación
  dueña, escritura `false`; `paymentSecrets`, `oauthStates` y `paymentEvents` cerradas por completo;
  `tickets` sigue sin dejar al cliente tocar `payment` (la lista `hasOnly` de update ya lo impide; el
  alta anónima no lo admite porque `isValidNewTicket` lista las llaves).
- `tests/firestore-rules`: nadie lee secretos ni estados; el cliente anónimo no puede crear un
  ticket con `payment`; el equipo no puede escribir `payment` ni `paymentAccounts`.
- `tests/server-routes`: conectar sólo admin de la ubicación; elegir cuenta ajena sólo admin de la
  principal; webhook con `external_reference` de otra bodega, `collector_id` distinto o monto
  distinto no cambia nada; el mismo evento dos veces no duplica.
- Sandbox de Mercado Pago con usuarios de prueba (vendedor y comprador) para OAuth, cobro, reembolso
  y contracargo antes de cerrar la fase. Lo que no se pueda probar en sandbox se anota como pendiente
  de Elias, no se marca.

### 6.5 Variables de entorno (consola de App Hosting, nunca `apphosting.yaml`)

| Variable             | Secreto | Para qué                                          |
| -------------------- | ------- | ------------------------------------------------- |
| `MP_CLIENT_ID`       | No      | Número de la aplicación de Mercado Pago de Elias  |
| `MP_CLIENT_SECRET`   | Sí      | Canje y renovación de tokens                      |
| `MP_WEBHOOK_SECRET`  | Sí      | Validar `x-signature` (si la aplicación lo emite) |
| `PAYMENTS_TOKEN_KEY` | Sí      | Llave de 32 bytes (base64) para cifrar los tokens |

Se documentan en `.env.example` y en el runbook en el mismo commit que las use.

### 6.6 Lo que Elias tiene que hacer una vez (titular)

1. Crear la aplicación en "Tus integraciones" de Mercado Pago con su cuenta (tipo Checkout Pro,
   con OAuth/marketplace), activar PKCE y registrar el redirect
   `https://{dominio de la plataforma}/api/payments/mp/callback`.
2. Pedir `offline_access` en los permisos de la aplicación.
3. Crear usuarios de prueba (vendedor y comprador) para el sandbox.
4. Cargar las cuatro variables en App Hosting.
5. Confirmar con su contador el punto 4 (sin comisión por venta, sin tocar el dinero).

### 6.7 Pantallas

- **Ajustes → Tienda (por ubicación):** tarjeta "Cobro" con tres opciones (Trato directo · Datos de
  pago · Cobro en línea). En línea: "Conectar Mercado Pago" o elegir una cuenta ya conectada;
  estado (Activa · Reconectar · Desconectada); texto fijo: "El dinero cae en tu cuenta de Mercado
  Pago. Mercado Pago te cobra su comisión. Reembolsos, contracargos y facturas los manejas tú desde
  tu cuenta. Runa Stock no cobra comisión."
- **Tablero de tickets:** chip de pago (Por cobrar · Pagado · Reembolsado · Contracargo); botón
  "Confirmar y cobrar" con el monto editable; "Copiar enlace de pago" para WhatsApp; "Marcar
  pagado" en nivel 1.
- **Seguimiento público:** "Pagar $X" (botón a `checkoutUrl`) o los datos de transferencia; después,
  "Pagado". Sin datos de la cuenta de Mercado Pago del vendedor más allá del nombre de la tienda.
- Móvil primero, montos en Geist Mono, sin colores literales.

---

## 7. Fases sugeridas (cuando se pida)

| Fase | Qué                                                                                                                  | Tamaño  |
| ---- | -------------------------------------------------------------------------------------------------------------------- | ------- |
| P-1  | Nivel 1: `storefronts.payments` (manual), datos en el seguimiento, `ticket.payment` manual, `online` en ventas       | Chica   |
| P-2  | Conectar Mercado Pago: aplicación, OAuth con PKCE, cifrado, `paymentAccounts`, pantalla de Ajustes, reglas y pruebas | Mediana |
| P-3  | Cobro: preferencia al confirmar, webhook, estados del ticket, avisos push y correo, pruebas de servidor              | Mediana |
| P-4  | Reembolsos y contracargos reflejados (webhook), "Cobrar al pedir" opcional, reportes con método en línea             | Chica   |
| P-5  | Legales (términos, privacidad, `LEGAL_TERMS_VERSION`), guía de usuario, runbook, pruebas manuales en sandbox         | Chica   |

---

## 8. Lo que queda fuera

- Cobrar comisión por venta, dispersiones o cualquier saldo en cuentas de Elias.
- Pagos con tarjeta dentro de la página (Bricks / Checkout API): obliga a cambiar la CSP y carga
  JavaScript de Mercado Pago. Checkout Pro redirige y no toca la CSP.
- Pago en el punto con terminal (Point, Clip): es venta presencial, ya entra como `card`.
- Suscripciones de Runa Stock: siguen por transferencia, por fuera.

---

## 9. Decisiones abiertas para Elias

| Id   | Pregunta                                                  | Recomendación                                  | Por qué                                                                                   |
| ---- | --------------------------------------------------------- | ---------------------------------------------- | ----------------------------------------------------------------------------------------- |
| D-P1 | Proveedor del cobro en línea                              | Mercado Pago (OAuth)                           | Único con alta ligera y responsabilidad 100 % del vendedor; Stripe Express no lo permite. |
| D-P2 | ¿Cuándo se cobra?                                         | Al confirmar; "al pedir" como opción del punto | El ticket no aparta existencia; cobrar al pedir convierte faltantes en reembolsos.        |
| D-P3 | ¿Varias ubicaciones pueden usar la misma cuenta?          | Sí, la elige el admin de la principal          | "6 cuentas" sólo cuando son 6 dueños.                                                     |
| D-P4 | ¿Nivel 1 (datos de pago manuales) primero y por separado? | Sí                                             | Gratis, sin riesgo y sirve hoy a quien no quiere conectar nada.                           |
| D-P5 | Comisión de plataforma                                    | 0, sin `marketplace_fee`                       | Deja a Runa Stock fuera del cobro, de retenciones y de reembolsos proporcionales.         |
| D-P6 | ¿Stripe Standard como alterno?                            | No por ahora                                   | Mismo diseño con otro `provider` si un cliente ya opera en Stripe.                        |
