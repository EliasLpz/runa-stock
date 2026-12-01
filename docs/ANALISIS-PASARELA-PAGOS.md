# Pasarela de pagos en la tienda: análisis y recomendación

> **Estado (1-dic-2026, versión final):** análisis cerrado; todas las decisiones (D-P1 a D-P14)
> tomadas por Elias. Plan de ejecución en `docs/phases/PHASE-17-COBRO-1-DATOS-DE-PAGO.md` (nivel 1,
> va primero) y `docs/phases/PHASE-18-COBRO-2-MERCADO-PAGO.md` (nivel 2, en bloques). Se arranca con
> el VoBo de Elias. Análisis sobre `develop` (1.2.6).

**Pedido de Elias:** cobrar en línea desde la tienda sin repetir lo de Runa Forge. La bodega tiene
su cuenta y cada punto, si quiere cobrar con tarjeta, liga la suya: Charly con 5 puntos serían hasta
6 cuentas, cada una dada de alta por su responsable. Es opcional: quien no lo active sigue con datos
de pago o trato directo. Runa Stock sólo da la conexión; el dinero no pasa por la plataforma, y
reembolsos, impuestos, CFDI y contracargos son de cada quien.

---

## 0. Resumen

1. **En Stripe, lo que se pedía no existe.** "Express" y "sin riesgo para la plataforma" se
   excluyen por definición: con Express la plataforma paga las comisiones **y** responde por las
   pérdidas. La única fila donde Stripe asume todo es Standard, que es una cuenta de Stripe completa
   con su alta (RFC exacto, CLABE, sitio web, domicilio, descripción del negocio, verificación). Lo
   tedioso de Runa Forge no era la pantalla: era el alta. El onboarding embebido no lo quita.
2. **Decidido: Mercado Pago conectado por OAuth, una cuenta por ubicación, comisión de plataforma 0.** Conectar es "Iniciar sesión con Mercado Pago → Autorizar" (un minuto si ya tiene cuenta;
   Charly ya la tiene verificada por su terminal). El cobro se crea con el token de esa cuenta, así
   que el dinero cae directo en ella; Mercado Pago le cobra su comisión a ella, y reembolsos y
   contracargos se atienden en su cuenta. Runa Stock nunca toca el dinero.
3. **Cada quien liga la suya.** El admin de la bodega sólo conecta la de la bodega; el admin de cada
   punto conecta la de su punto. El dueño no ve ni toca las cuentas de los puntos (mismo criterio
   que el contacto por punto en `pdfSettings`).
4. **"Datos de pago" es la alternativa a no ligar Mercado Pago:** CLABE, beneficiario y, si quiere,
   su propio link de pago. Se muestran al cliente y el punto marca "Pagado" a mano. Es la única otra
   forma; si no configura ninguna, trato directo como hoy. Va en el plan, pero se arranca después de
   la base (D-P4).
5. **El momento del cobro se elige en Ajustes, por ubicación** (pestaña "Cobro"):
   - **Al confirmar** (por omisión): el punto convierte el ticket en venta o cotización y ahí se
     genera el cobro por el saldo. Lo de hoy, más un botón "Pagar". Sirve mientras el inventario no
     sea estable.
   - **Al pedir, en la tienda**: el cliente paga al hacer el pedido y, cuando Mercado Pago lo
     aprueba, el servidor crea la venta (descuenta), el ticket nace ya ligado y les llega correo al
     admin y a ventas. Para quien ya confía en su existencia.
6. **El cobro es un abono a la venta o cotización, no al ticket.** Ventas y cotizaciones ya tienen
   `payments[]`, `paidCents` y "por cobrar". El webhook sólo agrega un abono con método "En línea".
   Así no hay un segundo libro de pagos.
7. **Envíos** entran con el cobro al pedir: el cliente elige recoger o envío, captura la dirección,
   y cada ubicación configura si envía, cuánto cuesta o si se cobra aparte (§7).
8. **Capa de proveedores:** todo lo de Mercado Pago vive en un adaptador detrás de una interfaz
   (`connect`, `createCheckout`, `getPayment`, `parseWebhook`…). Cambiar o sumar otro proveedor es
   escribir otro adaptador, sin tocar ventas, tickets ni pantallas (§8).
9. Sin dependencias nuevas: la API de Mercado Pago es REST (`fetch`) y el cifrado de tokens sale de
   `node:crypto`. Sin Cloud Functions: el webhook es una ruta `/api`.
10. **Aparte y chico:** las ventas en terminal (presencial) hoy no guardan referencia. Se propone un
    campo opcional "Referencia" en cada pago (§10).
11. **Nace apagado y con piloto por bodega** (§9): Mercado Pago queda en "Sólo piloto" para la
    bodega de Elias y la de Charly; menús, botones, guía y landing obedecen la misma bandera, y al
    pasarla a "Encendido" aparece para todos. Datos de pago sale global desde el inicio.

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

| Opción                                                                 | Alta de cada ubicación                                                               | ¿Quién responde por reembolsos y contracargos?             | Costo por cobro (tarjeta, sin IVA)                                             | Varias cuentas por bodega            | Integración                                                                                                             | Veredicto                                                        |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| **Stripe Connect Express** (o `controller` con plataforma responsable) | Ligera (Stripe pide menos)                                                           | **Elias** (comisiones y pérdidas)                          | Stripe MX ~3.6 % + $3 MXN (de memoria, verificar)                              | Sí                                   | SDK `stripe` o REST                                                                                                     | **Descartada**: es justo lo que no se quiere.                    |
| **Stripe Connect Standard**                                            | **Pesada**: alta completa de Stripe por cuenta, revisión de días                     | La ubicación (Stripe le cobra a ella)                      | Igual que arriba                                                               | Sí, pero 6 altas completas           | REST + Account Links (o `@stripe/connect-js` embebido, dep nueva)                                                       | Funciona, es lo de Runa Forge. Sólo si un cliente ya usa Stripe. |
| **Mercado Pago OAuth** (Checkout Pro con el token del vendedor)        | **Ligera**: iniciar sesión en Mercado Pago y "Autorizar". Requiere cuenta verificada | La ubicación (Mercado Pago le cobra y le descuenta a ella) | 3.49 % + $4 (al instante), 3.19 % (7 a 14 días), 2.95 % (30 días); OXXO 3.79 % | Sí: cada ubicación conecta la suya   | REST con `fetch`, webhook en `/api`, sin SDK                                                                            | **Elegida (D-P1)**                                               |
| Mercado Pago "pega tu access token"                                    | Media (entrar al panel de desarrolladores y copiar una credencial)                   | La ubicación                                               | Igual que arriba                                                               | Sí                                   | Igual, pero Runa Stock guarda la credencial maestra de cada cuenta                                                      | Descartada: inseguro y confuso para un comerciante.              |
| **Conekta**                                                            | Alta de comercio con contrato y revisión                                             | La ubicación                                               | Desde 3.4 % + $3 (plan pymes, según QUASA 15-nov-2026)                         | Sólo si cada una da su llave privada | Llave privada por comercio; no hay modelo de cuentas conectadas para terceros (sólo dispersiones desde el saldo propio) | Descartada para varios dueños.                                   |
| **OpenPay (BBVA)**                                                     | Alta de comercio con revisión                                                        | La ubicación                                               | 2.9 % + $2.50 (tabla publicada, según QUASA)                                   | Sólo si cada una da su llave privada | Igual que Conekta; no se encontró modo plataforma                                                                       | Descartada para varios dueños.                                   |
| **Clip**                                                               | Fácil si ya tiene terminal Clip                                                      | La ubicación                                               | No verificado                                                                  | Sólo si cada una da su llave         | API con autenticación Basic por comercio; no se encontró modo plataforma (fuente secundaria)                            | Sirve como **link manual** (§5), no como integración.            |
| **Datos de pago manuales** (CLABE + link propio)                       | **Ninguna**: escribe su CLABE o pega su link                                         | La ubicación (Runa Stock ni se entera del dinero)          | SPEI gratis; el link, lo que cobre su proveedor                                | Sí                                   | Un campo de texto por tienda                                                                                            | **Recomendada como primer escalón**                              |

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

## 5. Las tres formas de cobro y la pestaña "Cobro"

Cada ubicación tiene en Ajustes → Tienda una pestaña **Cobro** con dos preguntas.

**¿Cómo te pagan?**

| Opción                  | Qué ve el cliente                                                                                | Qué hace el punto                               |
| ----------------------- | ------------------------------------------------------------------------------------------------ | ----------------------------------------------- |
| Trato directo (hoy)     | "Te contactamos para el pago"                                                                    | Cobra como acuerden                             |
| Datos de pago           | CLABE, beneficiario, banco, nota y, si lo puso, su link de pago (Mercado Pago, Clip, lo que sea) | Marca "Pagado" a mano (con referencia opcional) |
| Mercado Pago (en línea) | Botón "Pagar $X" (tarjeta, débito, saldo, SPEI, OXXO, meses)                                     | Nada: el webhook registra el abono              |

**¿Cuándo se cobra?** (sólo con Mercado Pago; con datos de pago siempre es al confirmar)

| Opción                     | Cuándo descuenta                           | Riesgo                                                         | Para quién                                     |
| -------------------------- | ------------------------------------------ | -------------------------------------------------------------- | ---------------------------------------------- |
| **Al confirmar** (omisión) | Al convertir el ticket en venta (como hoy) | Ninguno: se cobra lo que hay y al precio final                 | Inventario aún no estable (Charly, Héctor hoy) |
| **Al pedir**               | Cuando Mercado Pago aprueba el pago        | Vender algo que ya no hay → el punto reembolsa desde su cuenta | Bodegas con existencia confiable               |

El cambio de una a otra es un ajuste, no una migración: los tickets ya hechos siguen su camino.

---

## 6. Diseño de alto nivel

### 6.1 Modelo de datos

```
workspaces/{wid}/paymentAccounts/{locationId}         ← una por ubicación; lee sólo el admin de ESA ubicación
  provider: "mercadopago"
  externalUserId: string                               ← user_id de Mercado Pago
  externalLabel: string | null                         ← nickname o correo que devuelve el proveedor
  status: "active" | "needs_reconnect" | "disconnected"
  liveMode: boolean
  tokenExpiresAt: number
  connectedBy, connectedByName, connectedAt, updatedAt
  disconnectedAt: number | null                        ← desconectar archiva, no borra

paymentSecrets/{wid}__{locationId}                    ← allow read, write: if false
  provider, accessTokenEnc, refreshTokenEnc            ← AES-256-GCM con PAYMENTS_TOKEN_KEY (node:crypto)
  keyVersion: number                                   ← para rotar la llave

oauthStates/{nonce}                                    ← allow read, write: if false
  wid, locationId, uid, provider, codeVerifier (PKCE), returnTo, expiresAt (10 min), usedAt

storefronts/{wid}__{loc}.payments                      ← lo escribe /api/storefront, sólo el admin de esa ubicación
  method: "direct" | "manual" | "online"
  manual: { holder, bank, clabe, payLinkUrl, note } | null
  collectAt: "on_confirm" | "on_order"
  onlineEnabled: boolean                               ← espejo público "esta tienda cobra en línea" (sin datos de la cuenta)

storefronts/{wid}__{loc}.fulfillment                   ← §7

paymentIntents/{wid}__{intentId}                       ← allow read, write: if false (sólo servidor)
  provider, locationId, target: { kind: "sale" | "quotation" | "order", id }
  amountCents, currency: "MXN"
  checkoutId (preferenceId), checkoutUrl, expiresAt
  status: "open" | "approved" | "rejected" | "expired" | "refunded" | "charged_back"
  externalPaymentId, externalMethod, approvedAt
  orderDraft: {...} | null                             ← sólo "al pedir": carrito, cliente, entrega

workspaces/{wid}/paymentEvents/{provider}_{externalPaymentId}_{status}   ← bitácora e idempotencia del webhook
```

En las colecciones que ya existen:

- `sales/{id}.payments[]` y los pagos de cotización: `method` suma **`online`** ("En línea") y
  todos los pagos suman **`reference: string | null`** (§10). El abono en línea lleva
  `reference = externalPaymentId` y `byName = "Mercado Pago"`.
- `sales/{id}.extraLines`: hoy sólo las usan las ventas que vienen de cotización; se abren para la
  venta de la tienda con el concepto "Envío" (no mueve inventario ni tiene costo).
- `tickets/{id}` suma `payment: { status, intentId, method }` y `fulfillment` (§7), ambos escritos
  sólo por el servidor. La regla de update ya limita las llaves que el equipo toca y el alta anónima
  no los admite.
- **Feature flags:** `enableOnlinePayments` (nivel 2) nace en "Sólo piloto" por bodega y
  `enablePaymentDetails` (nivel 1) nace encendida. Detalle en §9.
- **D-P7:** el admin de la bodega ve en Puntos y en Tiendas una marca "Cobra en línea" por ubicación
  (sale de `storefronts.payments.onlineEnabled`), sin correo, cuenta ni montos.

**Quién hace qué (regla gemela en servidor, como `pdfSettings`):**

| Acción                                        | Admin de esa ubicación | Admin de la bodega (sobre un punto) | Ventas |
| --------------------------------------------- | ---------------------- | ----------------------------------- | ------ |
| Conectar / desconectar su Mercado Pago        | Sí                     | **No**                              | No     |
| Ver la cuenta ligada (correo, estado)         | Sí                     | No; sólo "cobra en línea: sí/no"    | No     |
| Elegir método y momento de cobro              | Sí                     | No                                  | No     |
| Generar/copiar el enlace de pago de un ticket | Sí                     | —                                   | Sí     |
| Marcar pagado (datos de pago)                 | Sí                     | —                                   | Sí     |

El chequeo es el rol **en esa ubicación** (`roleAt(wid, loc) == "admin"`), no el acceso que la
principal tiene a todo, porque el dinero de un punto no es de la bodega (D-P3).

### 6.2 Rutas `/api` (Admin SDK, regla FIX-2018)

| Ruta                                                    | Quién                 | Qué hace                                                                                                                                                                                                               |
| ------------------------------------------------------- | --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/payments/{provider}/connect`                 | admin de la ubicación | Crea `oauthStates/{nonce}` con PKCE (S256) y devuelve la URL de autorización del proveedor.                                                                                                                            |
| `GET /api/payments/{provider}/callback`                 | el proveedor redirige | Valida `state` (existe, no usado, no vencido), cambia `code` por tokens, cifra y guarda, crea `paymentAccounts/{loc}`, redirige a `returnTo` (validado contra el dominio de la plataforma o `domains/{host}`).         |
| `POST /api/payments/{provider}/disconnect`              | admin de la ubicación | Marca la cuenta `disconnected`, borra los secretos y regresa la tienda a "datos de pago" o "trato directo".                                                                                                            |
| `POST /api/payments/checkout`                           | ventas o admin        | Al confirmar: crea el intento por el **saldo** de una venta o cotización y devuelve el enlace.                                                                                                                         |
| `POST /api/storefront/order`                            | público (App Check)   | Al pedir: valida carrito y entrega con `publicListings` y `fulfillment`, calcula el total en el servidor, crea el intento con `orderDraft` y devuelve el enlace. Todavía no hay ticket ni venta.                       |
| `POST /api/payments/{provider}/webhook?w={wid}&l={loc}` | el proveedor          | Contesta 200 rápido. **No confía en el cuerpo**: consulta el pago con el token de esa ubicación, comprueba referencia, cobrador y monto, y aplica el resultado en transacción (§6.3). Idempotente por `paymentEvents`. |
| `POST /api/payments/{intentId}/mark-paid`               | ventas o admin        | Datos de pago: registra el abono manual (método, monto, referencia).                                                                                                                                                   |

`external_reference` del cobro = `{wid}:{intentId}`; `notification_url` lleva `w` y `l` para saber
con qué token consultar. Sin `marketplace_fee`. `back_urls` vuelven al seguimiento del pedido en el
dominio de la tienda.

### 6.3 Flujo "al confirmar" (por omisión)

```
Cliente                   Servidor                                  Punto                       Mercado Pago
  │ pide ─────────────────▶ ticket new (como hoy, sin cobro)
  │                                                               ◀── revisa existencia
  │                                                                   "Vender" (sin entregar) o "Cotizar"
  │                         venta (descuenta, por cobrar) ◀───────────┘
  │                         POST /payments/checkout (saldo de la venta)
  │                         preferencia con token del punto ─────────────────────────────────▶
  │ ◀── seguimiento: "Pagar $X" (y el punto le manda el enlace por WhatsApp)
  │ paga ────────────────────────────────────────────────────────────────────────────────────▶ cobra en la cuenta del punto
  │                         webhook ◀──────────────────────────────────────────────────────────┘
  │                         consulta el pago → abono "online" a la venta (paidCents sube)
  │                         ticket.payment = paid, push al punto
  │                                                               ◀── "Pagado"; entrega y cierra
```

**D-P8:** el cobro en línea no se genera solo al vender: es un botón "Cobrar en línea" en la venta,
en el ticket y en la cotización (también "Copiar enlace" para WhatsApp). Si el cliente paga en
mostrador, la venta se cobra como hoy y nunca se crea enlace.

Con cotización es igual: el abono cae en la cotización (que ya admite pagos) y al aprobarla pasa a
la venta como hoy. Si el punto cancela la venta antes del pago, el intento se marca `expired` y el
enlace deja de servir; si ya estaba pagada, primero reembolsa en su cuenta (el webhook lo refleja).

### 6.4 Flujo "al pedir" (en la tienda)

```
Cliente                   Servidor                                               Mercado Pago
  │ carrito + recoger/envío + datos ─▶ POST /storefront/order
  │                         total en servidor (vitrina + envío), intento con orderDraft
  │ ◀── redirige a Checkout Pro ───────────────────────────────────────────────────▶
  │ paga ──────────────────────────────────────────────────────────────────────────▶ cobra en la cuenta del punto
  │                         webhook "approved" ◀─────────────────────────────────────┘
  │                         en UNA transacción:
  │                           · crea la venta (origin "ticket", vendedor "Tienda en línea"),
  │                             descuenta con la misma lógica que /api/sales (asignaciones del punto, D-7.5)
  │                             y la deja pagada con el abono "online" (+ línea "Envío")
  │                           · crea el ticket ya ligado (saleId) en "Nuevo"
  │                           · si alguna línea dejó existencia negativa: aviso en la venta y en el ticket
  │                         correo al admin y a ventas de la ubicación + push; correo al cliente si dejó
  │ ◀── vuelve al seguimiento del pedido
```

Puntos finos:

- **Nada se crea antes de que el pago se apruebe.** Un carrito abandonado no deja tickets basura. El
  intento vence (`expiration_date_to`) a los 30 min.
- **Pagos que tardan** (OXXO, efectivo; D-P9): por omisión se excluyen
  (`excluded_payment_types`) para que la aprobación sea inmediata. Cada ubicación tiene la casilla
  "Aceptar OXXO y efectivo (tardan hasta 3 días)". Con ella encendida, el webhook `pending` crea el
  ticket en "Esperando pago" (se ve en el tablero, todavía sin venta ni descuento) y el cobro vence
  a los 3 días; al aprobarse se crea la venta como en el caso normal, y si vence, Mercado Pago avisa
  `cancelled` y el ticket se cancela solo. Costo de implementarlo: un estado más del ticket y el
  manejo del vencimiento, todo dentro del mismo `applyPayment`. Es chico; la parte delicada es que
  durante esos días la existencia no se aparta, y eso se dice junto a la casilla.
- **"Avisa y no bloquea":** si cuando llega el pago ya no alcanza, la venta se hace igual con su
  aviso. El punto decide: lo consigue o reembolsa desde su cuenta de Mercado Pago y cancela la
  venta en Runa Stock (el webhook de `refunded` marca el pago).
- **Precio:** el de vitrina de `publicListings` en el momento del pedido, guardado en `orderDraft`.
  Si cambia mientras paga, se respeta lo que se le mostró.
- **El vendedor de la venta** es "Tienda en línea" (`byName`), para que en reportes se distinga de la
  venta en mostrador.

### 6.5 Reglas y pruebas

- `firestore.rules`: `paymentAccounts/{loc}` lectura sólo para `roleAt(wid, loc) == "admin"`,
  escritura `false`; `paymentSecrets`, `oauthStates`, `paymentIntents` y `paymentEvents` cerradas.
  `storefronts.payments` y `fulfillment` siguen escritos por `/api/storefront`.
- `tests/firestore-rules`: nadie lee secretos, estados ni intentos; el admin de la bodega no lee la
  cuenta de un punto; el cliente anónimo no crea tickets con `payment` o `fulfillment`.
- `tests/server-routes`: conectar/desconectar sólo el admin de esa ubicación (el de la bodega,
  rechazado en un punto); webhook con referencia de otra bodega, cobrador distinto o monto distinto
  no cambia nada; el mismo evento dos veces no duplica el abono ni la venta; `storefront/order` con
  precios o envío alterados desde el cliente no los respeta.
- Sandbox de Mercado Pago con usuarios de prueba (vendedor y comprador) para OAuth, cobro,
  reembolso y contracargo antes de cerrar cada fase. Lo que no se pueda probar en sandbox se anota
  como pendiente de Elias, no se marca.

### 6.6 Casos de borde

| Caso                                                                         | Qué pasa                                                                                                                                                                                                                                            | Por qué                                                                                                                          |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| **El admin que conectó la cuenta deja el punto o deja de ser admin** (D-P14) | La conexión se corta sola (`disconnected`, secretos borrados) en la misma ruta que quita o cambia el rol, y la tienda regresa a datos de pago o trato directo. El nuevo admin conecta la suya. Se avisa al dueño con la marca "cobra en línea: no". | La cuenta es de una **persona**, no del punto. Si no se corta, el punto seguiría cobrando a la cuenta de alguien que ya no está. |
| Se archiva un punto                                                          | Igual: se desconecta y su tienda se cierra como hoy.                                                                                                                                                                                                | Mismo motivo.                                                                                                                    |
| El super admin suspende la bodega                                            | La tienda ya no abre, así que no se generan cobros. El webhook **sí** registra lo que estaba en vuelo.                                                                                                                                              | Un pago hecho se registra siempre; suspender no borra nada.                                                                      |
| Se elimina una bodega o cuenta desde `/admin`                                | Se borran sus secretos y estados junto con lo demás.                                                                                                                                                                                                | Que no queden tokens huérfanos.                                                                                                  |
| Exportar bodega (JSON)                                                       | Incluye qué ubicaciones cobran en línea y los abonos "En línea"; **nunca** tokens ni secretos.                                                                                                                                                      | La exportación es lista blanca.                                                                                                  |
| Emuladores, e2e y `seed:presentacion`                                        | Un proveedor `fake` que implementa la misma interfaz (§8): "conecta" sin salir, genera un enlace local y simula el webhook. Sólo existe con `NODE_ENV !== "production"` o con emuladores.                                                           | Mercado Pago no corre en los emuladores, y la demo necesita mostrar el flujo sin cuentas reales.                                 |
| Mercado Pago caído o lento al crear el cobro                                 | Error legible ("Mercado Pago no respondió, intenta de nuevo o cobra en mostrador"), nada a medias: el intento se guarda después de que el proveedor contesta.                                                                                       | Lección de FIX-1944: el mensaje dice de quién es el problema.                                                                    |
| El cliente paga dos veces el mismo enlace                                    | El segundo abono se registra (es dinero real) y la venta avisa "pagado de más"; el punto reembolsa el excedente.                                                                                                                                    | "Avisa y no bloquea"; el webhook no puede rechazar un pago ya hecho.                                                             |

### 6.7 Variables de entorno (consola de App Hosting, nunca `apphosting.yaml`)

| Variable             | Secreto | Para qué                                          |
| -------------------- | ------- | ------------------------------------------------- |
| `MP_CLIENT_ID`       | No      | Número de la aplicación de Mercado Pago de Elias  |
| `MP_CLIENT_SECRET`   | Sí      | Canje y renovación de tokens                      |
| `MP_WEBHOOK_SECRET`  | Sí      | Validar `x-signature` (si la aplicación lo emite) |
| `PAYMENTS_TOKEN_KEY` | Sí      | Llave de 32 bytes (base64) para cifrar los tokens |

Se documentan en `.env.example` y en el runbook en el mismo commit que las use.

### 6.8 Lo que Elias tiene que hacer una vez (titular)

1. Crear la aplicación en "Tus integraciones" de Mercado Pago con su cuenta (Checkout Pro, con
   OAuth), activar PKCE, pedir `offline_access` y registrar el redirect
   `https://{dominio de la plataforma}/api/payments/mercadopago/callback`.
2. Crear usuarios de prueba (vendedor y comprador) para el sandbox.
3. Cargar las cuatro variables en App Hosting.
4. ~~Confirmar con su contador~~ Hecho (1-dic-2026): sin comisión por venta y sin dinero en sus
   cuentas, Runa Stock no retiene; sólo sus suscripciones, que ya tenía contempladas.

---

## 7. Envíos

Hoy la tienda sólo contempla "pasa por él". Con cobro al pedir hace falta saber, antes de cobrar,
cómo se entrega y cuánto cuesta. Con cobro al confirmar también sirve: el punto ve la dirección y
suma el envío a la venta.

**Configuración por ubicación** (`storefronts.fulfillment`, en su propia pestaña **Entrega** de Ajustes →
Tienda, D-P10: aplica también a trato directo y datos de pago):

```
pickup:   { enabled: boolean, note: string | null }          ← "Recoger en tienda" (dirección del punto)
delivery: { enabled: boolean,
            coverageNote: string | null,                     ← "Sólo zona metropolitana de Monterrey"
            costMode: "fixed" | "free_over" | "separate",
            feeCents: number | null,                         ← fixed y free_over
            freeOverCents: number | null,                    ← free_over: gratis desde este total
            note: string | null }                            ← "Entregamos de 1 a 3 días hábiles"
```

| `costMode`  | Al pedir (cobro en línea)                                                                                                      | Al confirmar                            |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------- |
| `fixed`     | Se suma al cobro como línea "Envío"                                                                                            | El punto la ve y la suma a la venta     |
| `free_over` | Fijo hasta el monto; gratis después                                                                                            | Igual                                   |
| `separate`  | Se cobran sólo los productos; el envío se arregla aparte (datos de pago o contra entrega) y la pantalla lo dice antes de pagar | El punto lo cotiza y lo suma a la venta |

**El envío no es producto (D-P11):** se registra en la venta como línea "Envío" y en reportes como
**ingreso por envíos**, aparte; no entra en la utilidad por producto ni en el margen, porque no tiene
costo en Runa Stock y lo deformaría.

**Lo que captura el cliente** (si elige envío): nombre de quien recibe, teléfono, calle y número,
colonia, código postal, ciudad, estado y referencias. Se guarda en el ticket (`fulfillment.address`)
y sólo lo ven la ubicación y la principal, como hoy el teléfono. Es dato personal nuevo: entra en el
aviso de privacidad.

**En el tablero:** el ticket dice "Recoger" o "Envío" con la dirección; "Listo para entregar" se
muestra como "En camino" al cliente cuando es envío, con un campo opcional "Paquetería y guía". No
hace falta un estado nuevo.

**Fuera de alcance:** cotizar guías con paqueterías (Envía, Skydropx, Mercado Envíos) o calcular por
distancia. Si un cliente lo pide, es otro análisis.

---

## 8. Capa de proveedores (para poder cambiar o sumar otro)

Sí se puede, y conviene hacerlo desde la primera fase. La regla: **nada fuera del adaptador sabe que
existe Mercado Pago.** Ventas, cotizaciones, tickets y pantallas sólo conocen "intento de pago",
"abono en línea" y "cuenta conectada".

```ts
// src/entities/payment/model/provider.ts  (sólo tipos, sin I/O)
type PaymentProviderId = "mercadopago"; // mañana: | "stripe" | "clip"…

interface PaymentProvider {
  id: PaymentProviderId;
  label: string; // "Mercado Pago"
  // Conexión
  authorizeUrl(input: { state: string; codeChallenge: string; redirectUri: string }): string;
  exchangeCode(input: {
    code: string;
    codeVerifier: string;
    redirectUri: string;
  }): Promise<ProviderTokens>;
  refresh(tokens: ProviderTokens): Promise<ProviderTokens>; // rota el refresh si el proveedor lo hace
  revoke?(tokens: ProviderTokens): Promise<void>;
  // Cobro
  createCheckout(
    tokens: ProviderTokens,
    input: CheckoutInput,
  ): Promise<{ checkoutId: string; url: string; expiresAt: number }>;
  getPayment(tokens: ProviderTokens, externalPaymentId: string): Promise<NormalizedPayment>;
  // Webhook
  verifyWebhook(request: Request, secret: string | undefined): Promise<boolean>;
  parseWebhook(body: unknown, url: URL): { externalPaymentId: string } | null;
}

type NormalizedPaymentStatus =
  "pending" | "approved" | "rejected" | "refunded" | "charged_back" | "cancelled";
interface NormalizedPayment {
  externalPaymentId: string;
  externalReference: string; // "{wid}:{intentId}"
  collectorId: string; // debe coincidir con paymentAccounts.externalUserId
  amountCents: number;
  status: NormalizedPaymentStatus;
  method: string; // "credit_card", "debit_card", "account_money", "bank_transfer"…
  approvedAt: number | null;
}
```

- **Dónde vive:** tipos y estados normalizados en `src/entities/payment` (FSD); los adaptadores en
  `src/entities/payment/api/providers/mercadopago.server.ts` (sólo servidor, `fetch` + Admin SDK); un
  registro `getPaymentProvider(id)` en `server.ts`. Las rutas son `/api/payments/[provider]/…` y
  resuelven el adaptador por el segmento.
- **Lo que se guarda es genérico:** `provider`, `externalUserId`, `externalPaymentId`,
  estados normalizados. Nada de `preference_id` o `collector_id` fuera del adaptador.
- **El núcleo** (`applyPayment(intent, normalizedPayment)`) es una función de servidor que no sabe
  del proveedor: registra el abono, crea la venta del pedido o marca el reembolso. Es la única que
  toca ventas y tickets, y es la que se prueba a fondo.
- **Sumar otro proveedor** = un archivo nuevo que implemente la interfaz, una opción más en la
  pestaña Cobro y sus variables. Si el otro no tiene OAuth (Clip, Conekta), `authorizeUrl` y
  `exchangeCode` no aplican y se pediría su llave; eso va contra el criterio de alta fácil, así que
  la interfaz lo permite pero no se recomienda.
- **Si Mercado Pago falla o se cambia:** las cuentas ya conectadas se quedan en su proveedor; cada
  ubicación vuelve a "datos de pago" con un clic y los abonos ya registrados no se tocan.

---

## 9. Feature flag con piloto por bodega

### 9.1 Qué pidió Elias

- Nivel 0 (trato directo) ya existe y nivel 1 (datos de pago) sale **global** sin piloto: es sólo
  información. Lleva su bandera normal (`enablePaymentDetails`, nace encendida) para poder apagarlo
  en un incidente, como cualquier módulo.
- Nivel 2 (Mercado Pago) **nace apagado globalmente** y encendido sólo para una lista blanca: la
  bodega de Elias y la de Charly. Charly prueba con la cuenta de Mercado Pago que ya tiene; si no hay
  problema, se libera global.

### 9.2 Por qué por bodega y no por correo

Elias dejó elegir (correos, usuarios o bodegas, "lo que sea más fácil"). **Por bodega**, elegida de
la lista de bodegas que `/admin` ya muestra:

- **La tienda pública no tiene usuario.** Con una lista de correos habría que inventar una regla
  ("cobra si la cuenta la conectó alguien del piloto"). Con bodegas, la tienda pertenece a una
  bodega y la regla es la misma para el panel y para el público.
- **Ya existe casi todo:** el diálogo de banderas por bodega (`WorkspaceFlagsDialog`, Fase 15) y su
  ruta `/api/admin/workspaces/{wid}/features`. Sólo se suma una opción "Piloto" al selector.
- **Sin datos personales nuevos:** no hay que guardar ni mostrar correos en ningún lado.
- Lo que se pierde: no se puede dar el piloto a una persona suelta dentro de una bodega. Para una
  prueba con Charly no hace falta: es su bodega con sus puntos.

### 9.3 Cómo encaja con las banderas de hoy

Hoy hay dos capas: `appConfig/featureFlags` (booleanos globales, lectura pública, la regla sólo
admite `true/false` de llaves conocidas) y `workspaces/{wid}.featureOverrides` (una bodega sólo puede
apagar; el apagado global gana, D-15.4). Se agrega el piloto, **genérico** para cualquier módulo
futuro:

```
appConfig/featureFlags
  enableOnlinePayments: boolean                        ← encendido para todos
  pilotEnableOnlinePayments: boolean                   ← piloto activo (sigue siendo booleano: la regla no cambia de forma)

workspaces/{wid}.featurePilots: string[]               ← ["enableOnlinePayments"]; lo escribe sólo /api/admin
```

| Estado en `/admin` | `enableOnlinePayments` | `pilotEnableOnlinePayments` | Quién lo tiene                                           |
| ------------------ | ---------------------- | --------------------------- | -------------------------------------------------------- |
| Apagado            | `false`                | `false`                     | Nadie, ni las bodegas piloto (interruptor de incidentes) |
| Sólo piloto        | `false`                | `true`                      | Las bodegas con la bandera en `featurePilots`            |
| Encendido          | `true`                 | da igual                    | Todas, salvo las que lo tengan apagado                   |

- **Resolución** (función pura en `entities/feature-flags`, la misma en el hook del cliente, en el
  guard de servidor y en la tienda pública):
  `on(flag, wid) = overrides[flag] !== false && (global[flag] || (global.pilot[flag] && featurePilots.includes(flag)))`.
  Apagar una bodega sigue ganando, también sobre su piloto (D-15.4).
- **Panel de `/admin`:** en la pestaña de banderas, las que admiten piloto muestran el selector de
  tres estados y, debajo, "Bodegas en piloto" con los nombres y un botón para agregar desde la lista
  de bodegas. En el diálogo de cada bodega, el selector de esa bandera suma "Piloto" a "Hereda" y
  "Apagado".
- **Reglas:** `featurePilots` lo escribe sólo el servidor (el dueño no se agrega solo); la regla de
  `appConfig/featureFlags` suma la llave nueva a su `hasOnly`. Pruebas en `tests/firestore-rules`.

### 9.4 Qué cubre la bandera

| Lugar                                                 | Con la bandera apagada para esa bodega                                                        |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Ajustes → Cobro                                       | No aparece la opción Mercado Pago ni "¿Cuándo se cobra?" (sólo trato directo y datos de pago) |
| Conectar / callback de OAuth                          | 404 (guard de servidor)                                                                       |
| Botón "Cobrar en línea" en venta, ticket y cotización | No aparece; la ruta responde 404                                                              |
| Tienda: cobro al pedir                                | El carrito levanta ticket como hoy                                                            |
| Seguimiento: botón "Pagar"                            | No aparece                                                                                    |
| Indicador "cobra en línea" del dueño (D-P7)           | No aparece                                                                                    |
| Menú y pestañas                                       | Sin entradas de pagos en línea                                                                |
| **Webhook**                                           | **Nunca se apaga.** Un pago ya hecho se registra aunque la bandera se haya apagado después    |
| **Datos ya registrados**                              | Se siguen viendo: los abonos "En línea" en ventas y reportes no desaparecen                   |

Si una bodega sale del piloto, sus tiendas regresan solas a datos de pago o trato directo; las
cuentas no se desconectan y nada se pierde.

### 9.5 Landing y guía

- **Guía:** un módulo nuevo "Cobro en línea con Mercado Pago" con lo que el punto necesita saber:
  requisitos (cuenta de Mercado Pago verificada y ser admin de esa ubicación), cómo conectar, qué ve
  el cliente, al confirmar vs al pedir, envíos, comisiones (las de Mercado Pago; Runa Stock 0),
  **responsabilidades** (el dinero cae en su cuenta; reembolsos, contracargos, garantías y facturas
  son suyos; Runa Stock no toca el dinero), qué pasa si la conexión vence y cómo desconectar. Más un
  módulo corto de "Datos de pago" (nivel 1, global).
- **Cómo se gobierna:** la guía y la landing son públicas y estáticas (`generateStaticParams`,
  `cacheComponents`) y no saben de qué bodega es quien las lee. Entonces:
  - **Público (`/guia/cobro-en-linea` y la sección de la landing):** sólo con la bandera
    **encendida** global. Se leen las banderas con Admin SDK en un `"use cache"` con `cacheTag` que
    se invalida al guardar las banderas en `/admin`; apagada, el módulo no se lista y su URL da 404.
  - **Piloto:** el mismo contenido (un solo componente) se monta **dentro del panel**, en la pestaña
    Cobro ("Cómo funciona"), que sí sabe de qué bodega es. Charly lo lee ahí durante la prueba sin
    que se vea en público.
- **Landing:** una sección "Cobra en línea con Mercado Pago" (el dinero cae directo en la cuenta de
  cada tienda, sin comisión de Runa Stock) y un renglón en la lista de funciones. Mismo criterio:
  sólo con la bandera encendida global.

### 9.6 Lo que la guía tiene que decir (temas sensibles)

Pedido de Elias: que la guía deje claro todo lo delicado. Dos módulos, con el mismo tono que el
resto de la guía (directo, con capturas), gobernados como se dice en §9.5.

**Módulo "Cobro en línea con Mercado Pago"**

1. **Quién es responsable de qué.** El dinero cae directo en la cuenta de Mercado Pago de cada
   ubicación. Runa Stock no lo recibe, no lo retiene y no cobra comisión: sólo da la conexión.
   Reembolsos, contracargos, garantías, facturas (CFDI) e impuestos son de quien vende.
2. **Quién conecta.** Sólo el admin de esa ubicación conecta su propia cuenta. El dueño de la bodega
   no ve ni toca las cuentas de los puntos; sólo ve qué ubicaciones cobran en línea.
3. **Requisitos.** Cuenta de Mercado Pago verificada; cuentas nuevas pueden recibir el dinero a 7 días
   al principio (eso es de Mercado Pago).
4. **Comisiones.** Las cobra Mercado Pago a la cuenta del vendedor, según el plazo que tenga
   configurado (al instante, 7/14 o 30 días) y el medio de pago; meses con sobretasa. Runa Stock: 0.
5. **Al confirmar vs al pedir.** Qué pasa en cada uno, cuándo se descuenta la existencia y por qué
   "al pedir" sólo conviene con inventario confiable (puede haber que reembolsar).
6. **Anticipos.** "Cobrar en línea" propone el saldo; se puede cobrar menos (anticipo), nunca más.
7. **OXXO y efectivo.** Si se activan, el pedido queda "Esperando pago" hasta 3 días y en ese tiempo
   la existencia no se aparta; si vence, el pedido se cancela solo.
8. **Reembolsos.** Se hacen en la cuenta de Mercado Pago (total o parcial). Runa Stock registra un
   abono negativo y avisa en la venta, pero **no la cancela sola**: si la mercancía regresa o no se
   entregó, el punto cancela la venta para que vuelva la existencia. Paso a paso con capturas.
9. **Contracargos.** Qué son, que Mercado Pago descuenta el monto de la cuenta del vendedor si los
   pierde, que se responde con evidencia desde su cuenta y en qué plazo, y que Runa Stock sólo lo
   marca en la venta.
10. **Envíos.** Quién define el costo, qué pasa con "se cobra aparte" y que la entrega es
    responsabilidad de quien vende.
11. **Conexión vencida o desconectada.** La conexión dura 180 días y se renueva sola al usarse; si
    falla, la tienda regresa a datos de pago o trato directo y hay que reconectar. Desconectar no
    borra ventas ni pagos registrados.
12. **Preguntas frecuentes.** "¿Runa Stock puede ver mi saldo?" (no), "¿Puedo usar la cuenta de mi
    terminal?" (sí, es la misma cuenta de Mercado Pago), "¿Quién le factura al cliente?" (tú).

**Módulo "Datos de pago"**

1. Qué se muestra al cliente y cuándo (al confirmar el pedido).
2. **Confirmar antes de marcar pagado:** revisar el depósito en el banco o en la app, no sólo el
   comprobante que mande el cliente (los comprobantes se falsifican). Runa Stock no verifica nada.
3. La referencia del pago (folio u operación) para cruzar después.
4. Reembolsos y aclaraciones: entre el punto y su cliente, por fuera.

Los términos y el aviso de privacidad dicen lo mismo en lenguaje legal (P-7); la guía lo dice en
lenguaje de mostrador y enlaza a ellos.

### 9.7 Plan de piloto

1. Desplegar con `enableOnlinePayments` en "Sólo piloto" y las bodegas de Elias y de Charly en la
   lista.
2. Elias conecta su Mercado Pago en su bodega y prueba con usuarios de prueba o un cobro real chico.
3. Charly conecta la cuenta de su bodega y cobra un pedido real al confirmar.
4. Revisar en su cuenta de Mercado Pago que el dinero cayó ahí, sin pasar por Runa Stock, y que la
   venta quedó con su abono "En línea" y la referencia del pago.
5. Probar un reembolso desde su cuenta y ver que se refleja.
6. Sin problemas: pasar a "Encendido". La guía y la landing aparecen solas.

---

## 10. Referencia del pago en venta presencial (independiente)

Hoy **no** se guarda: `salePaymentSchema` tiene `at`, `amountCents`, `method` y `byName`; no hay
campo para el folio de la terminal.

Propuesta: `reference: string | null` (hasta 80 caracteres) en los pagos de venta y de cotización.
En el formulario aparece "Referencia (opcional)" cuando el método es tarjeta, transferencia u otro,
con ayuda "Folio u operación de la terminal o del banco". Se ve en el detalle de la venta, en el PDF y
en la búsqueda. Es la misma llave que usa el abono en línea (`reference = id del pago`), así que con
esto Charly puede cruzar lo de su terminal de Mercado Pago contra Runa Stock.

Es chico, no depende de nada de lo demás y se puede hacer cuando Elias diga (sirve desde ya).

---

## 11. Fases sugeridas

> El plan ejecutable con checkboxes está en `docs/phases/PHASE-17-COBRO-1-DATOS-DE-PAGO.md` (P-0 y
> P-4: datos de pago y referencia, va primero) y `docs/phases/PHASE-18-COBRO-2-MERCADO-PAGO.md`
> (P-1 a P-3 y P-5 a P-7 como bloques 18.1 a 18.6). Esta tabla queda como resumen.

| Fase | Qué                                                                                                                                                                                                                              | Tamaño  |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| P-0  | Referencia en los pagos (§10). Independiente.                                                                                                                                                                                    | Chica   |
| P-1  | Base: piloto por bodega en banderas (§9: tres estados, `featurePilots`, `/admin`, resolución única cliente/servidor/tienda), `entities/payment` con la interfaz y el núcleo `applyPayment`, `online` en métodos, reglas cerradas | Mediana |
| P-2  | Conectar Mercado Pago: aplicación, OAuth con PKCE, cifrado, `paymentAccounts/{loc}`, pestaña Cobro con permisos por ubicación, marca "Cobra en línea" para el dueño, "Cómo funciona" dentro del panel                            | Mediana |
| P-3  | Cobro al confirmar: botón "Cobrar en línea" en venta, ticket y cotización, webhook, abono, chip de pago en tablero y seguimiento                                                                                                 | Mediana |
| P-4  | Datos de pago (nivel 1, `enablePaymentDetails` global) y "marcar pagado"                                                                                                                                                         | Chica   |
| P-5  | Envíos: pestaña Entrega, captura de dirección, línea "Envío" como ingreso aparte, "En camino" y guía de paquetería                                                                                                               | Mediana |
| P-6  | Cobro al pedir: `storefront/order`, venta desde el webhook, correos al admin y a ventas, avisos de existencia, casilla de OXXO y efectivo                                                                                        | Mediana |
| P-7  | Reembolsos y contracargos reflejados, legales (términos, privacidad, `LEGAL_TERMS_VERSION`), guía y landing gobernadas por la bandera, runbook, pruebas manuales del piloto                                                      | Chica   |

¿Lo complica? Al confirmar es casi gratis: reusa el flujo de hoy y los abonos que ya existen. Lo
pesado es "al pedir" junto con envíos (P-5 y P-6), porque la venta la crea el servidor sin nadie
enfrente. Por eso van al final y se pueden posponer sin afectar lo demás.

---

## 12. Lo que queda fuera

- Comisión por venta, dispersiones o cualquier saldo en cuentas de Elias (D-P5).
- Stripe para las tiendas (D-P6). Stripe para la suscripción de Runa Stock, como en Runa Forge, es
  otro tema y hoy no hace falta.
- Pagos con tarjeta dentro de la página (Bricks / Checkout API): obliga a cambiar la CSP y carga
  JavaScript de Mercado Pago. Checkout Pro redirige y no toca la CSP.
- Integrar la terminal Point por API: la venta presencial ya entra como `card` con su referencia
  (§10).
- Cotizar guías con paqueterías (§7).

---

## 13. Decisiones

### Tomadas por Elias (1-dic-2026)

| Id       | Decisión                                                                                                                                                                                                                     |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D-P1     | Mercado Pago, conectado por OAuth.                                                                                                                                                                                           |
| D-P2     | El momento del cobro se configura por ubicación: al confirmar (venta o cotización) o al pedir en la tienda (§5).                                                                                                             |
| D-P3     | Una cuenta por ubicación. El admin de la bodega sólo conecta la de la bodega; cada admin de punto conecta la suya. El dueño no se mete con las cuentas de los puntos.                                                        |
| D-P4     | "Datos de pago" es la alternativa para quien no liga Mercado Pago; va en el plan, pero no se arranca hasta tener la base. Cuando salga, sale global.                                                                         |
| D-P5     | Comisión de plataforma 0. Runa Stock sólo da la infraestructura; el dinero no pasa por ella. Términos y aviso lo dicen.                                                                                                      |
| D-P6     | Stripe fuera por ahora; se contempla si un cliente lo pide (la capa de proveedores lo permite).                                                                                                                              |
| D-P7     | El admin de la bodega sólo ve qué ubicaciones cobran en línea ("sí/no"), sin datos de la cuenta.                                                                                                                             |
| D-P8     | El enlace no se genera solo: botón "Cobrar en línea" en venta, ticket y cotización. Se puede pagar en mostrador.                                                                                                             |
| D-P9     | Al pedir, OXXO y efectivo apagados por omisión, con casilla por ubicación para activarlos (§6.4).                                                                                                                            |
| D-P10    | Envíos en su propia pestaña "Entrega".                                                                                                                                                                                       |
| D-P11    | El envío se registra como ingreso aparte, fuera de la utilidad por producto.                                                                                                                                                 |
| D-P-flag | Mercado Pago nace apagado globalmente con piloto por bodega (la de Elias y la de Charly); menús, botones, guía y landing obedecen la bandera. Por bodega en vez de correos porque la tienda pública no tiene usuario (§9.2). |
| D-P12    | Si el punto reembolsa desde Mercado Pago, Runa Stock registra un abono negativo "Reembolso en línea" (baja `paidCents`) y avisa en la venta; **no** la cancela sola. Cancelar (y regresar existencia) lo decide el punto.    |
| D-P13    | "Cobrar en línea" sale con el saldo y quien vende lo puede bajar (anticipo), nunca subir.                                                                                                                                    |
| D-P14    | Si quien conectó la cuenta de un punto deja el punto o deja de ser admin, la conexión se corta sola y el nuevo admin conecta la suya (§6.6). Confirmada por Elias.                                                           |
| D-P-guía | Todo lo sensible (reembolsos, contracargos, anticipos, cobro en línea, OXXO, envíos, datos de pago) se documenta en la guía (§9.6).                                                                                          |
