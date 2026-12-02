# Fase 18 · Cobro 2: cobro en línea con Mercado Pago

> Estado: **en curso** (VoBo de Elias, 1-dic-2026: la bandera nace apagada y él pone en piloto su
> bodega y `seed-presentacion`) · Depende de: Fase 17 y Fase 15 ·
> Rama: `develop` · Análisis: `docs/ANALISIS-PASARELA-PAGOS.md` (§5 a §9, decisiones D-P1 a D-P14)
>
> **Código completo (2-dic-2026).** 18.1 a 18.6 están en `develop`, probadas con el proveedor
> simulado (pruebas de servidor, `seed:presentacion` y `e2e/cobro-al-pedir.spec.ts`). Falta sólo lo
> de Mercado Pago: el panel falla al "Editar aplicación" (Configuración avanzada) y no deja
> registrar la Redirect URL ni activar PKCE; soporte lo confirmó como falla de su plataforma (ticket
> **WCS-60772**). Cuando lo arreglen, la lista final del runbook (§7.2) lo deja andando sin cambiar
> código.

## Por qué

Que cada ubicación cobre en línea con **su propia** cuenta de Mercado Pago, sin que el dinero pase
por Runa Stock (comisión 0) y sin repetir el alta tediosa de Stripe de Runa Forge. Nace apagada y se
prueba primero con la bodega de Elias y la de Charly (piloto por bodega). La fase va en seis bloques;
cada uno es un commit propio en `develop` y se puede pausar entre bloques.

## Cómo se libera

| Momento                    | Qué                                                                             | Quién                |
| -------------------------- | ------------------------------------------------------------------------------- | -------------------- |
| Tras 18.1, 18.2 y 18.3     | Release con la bandera en **Sólo piloto** (bodegas de Elias y Charly)           | Elias (bump y merge) |
| Piloto (§9.7 del análisis) | Elias y Charly conectan, cobran, reembolsan                                     | Elias y Charly       |
| Piloto sin problemas       | Bandera a **Encendido** en `/admin` (no requiere deploy)                        | Elias                |
| Tras 18.4 y 18.5           | Release de envíos y cobro al pedir (se pueden posponer sin afectar lo anterior) | Elias                |
| 18.6                       | Guía pública y landing; se ven solas cuando la bandera está encendida           | —                    |

## Decisiones de la fase

Las de producto ya están tomadas en el análisis (D-P1 a D-P14). Las de implementación:

- **D-18.1 · Piloto por bodega, genérico.** `appConfig/featureFlags.pilot{Flag}` (booleano) +
  `workspaces/{wid}.featurePilots: string[]`. Tres estados en `/admin`: Apagado · Sólo piloto ·
  Encendido. Una sola función de resolución para cliente, servidor y tienda pública (§9.3).
- **D-18.2 · Capa de proveedores.** `entities/payment` con la interfaz `PaymentProvider`, estados
  normalizados y el núcleo `applyPayment`; adaptadores en `entities/payment/api/providers/*.server.ts`
  (`mercadopago` y `fake`). Nada fuera del adaptador sabe que existe Mercado Pago (§8).
- **D-18.3 · Sin SDK.** REST con `fetch`; cifrado AES-256-GCM con `node:crypto`. Cero dependencias
  nuevas.
- **D-18.4 · El webhook nunca se apaga** y no confía en el cuerpo: consulta el pago con el token de
  la ubicación y valida referencia, cobrador y monto (§6.2).
- **D-18.5 · Renovación perezosa del token** (al cobrar y al abrir la pestaña Cobro); sin cron.
- **D-18.6 · Proveedor `fake`** sólo fuera de producción o con emuladores, para e2e y
  `seed:presentacion`.
- **D-18.7 · El "cobra en línea" vive en `paymentStatus/{loc}.onlineEnabled`** (1-dic-2026), junto
  al "datos de pago: sí/no" de la Fase 17, y no en `storefronts.payments`. Por qué: `paymentStatus`
  ya es el espejo que el dueño puede leer de cada punto (D-17.3) y `/api/storefront` reescribe el
  documento de la tienda entero al guardar, así que un campo ajeno ahí se perdería. La tienda
  pública lo lee con Admin SDK de `paymentAccounts`.
- **D-18.9 · Envíos y cobro al pedir van con la bandera de cobro en línea** (2-dic-2026). La
  pestaña Entrega, el envío en la tienda y "¿Cuándo se cobra?" se ven sólo con
  `enableOnlinePayments` resuelta para la bodega (piloto incluido). Por qué: son parte del mismo
  piloto y no conviene estrenar envíos en todas las bodegas antes de probarlos.
- **D-18.10 · El pedido con envío o cobro al pedir nace en el servidor** (`/api/storefront/order`).
  La tienda sólo de recoger y sin cobro al pedir sigue con el alta anónima de siempre (Fase 12).
  Por qué: el costo del envío y el total los calcula el servidor con la entrega de la tienda y el
  precio de la vitrina; las rutas `/api` no pasan por App Check, así que la ruta no confía en nada.
- **D-18.11 · Cobro al pedir: el ticket nace cuando se aprueba el pago.** El intento guarda el
  pedido (`orderDraft`, con el id del ticket apartado); el pago aprobado crea venta (vendedor
  "Tienda en línea"), abono y ticket en una transacción. Si se acabó la existencia, la pieza con
  serie que falta entra como concepto y lo demás deja existencia negativa, con aviso en la venta y
  el ticket ("avisa y no bloquea"). OXXO pendiente crea el ticket "Esperando pago"; vencido, lo
  cancela. Mientras no hay ticket, el seguimiento dice "Confirmando tu pago".
- **D-18.12 · Guía y landing con banderas en caché.** `getPublicFeatureFlags` en `"use cache"`
  (`cacheLife("minutes")`, `cacheTag("feature-flags")`); `/api/admin/feature-flags` la marca vieja al
  guardar en `/admin`. Las páginas siguen prerenderizadas.
- **D-18.8 · Checkout Pro con la API de Orders** (Elias, 1-dic-2026). Al crear la aplicación,
  Mercado Pago marca la API de Preferences como "será descontinuada pronto". Una orden
  (`POST /v1/orders`, `type: online`, `processing_mode: manual`, `X-Idempotency-Key`) por intento;
  su id es el "pago" normalizado y `GET /v1/orders/{id}` da estado, `total_paid_amount`,
  reembolsos (`transactions.refunds`) y el cobrador (`user_id`). El webhook es el de la aplicación
  (evento "Order (Mercado Pago)", `type: order`) y no trae la ubicación: se busca el intento con
  ese `checkoutId`.

## Fuera de alcance

- Stripe (D-P6), comisión por venta (D-P5), Bricks/Checkout API dentro de la página, terminal Point
  por API, cotizar guías con paqueterías.

---

## Bloque 18.1 · Base: piloto por bodega y capa de proveedores

- [x] `entities/feature-flags`: `enableOnlinePayments` (default `false`), `pilotEnableOnlinePayments`
      (default `false`), lista `PILOTABLE_FLAG_KEYS`, `featurePilots` en el esquema de la bodega y
      `resolveFeatureFlags(global, overrides, pilots)` (prueba de la tabla de §9.3, incluido que el
      apagado de la bodega gana sobre su piloto).
- [x] `assertFeatureEnabled` y `useWorkspaceFeatureFlags` pasan los pilotos; `loadPublicStore` igual.
- [x] `/api/admin/workspaces/{wid}/features` acepta "piloto"; ruta para el estado de tres posiciones.
      (El estado global se guarda como hoy, desde `/admin` con la regla de super admin: Apagado =
      `false/false`, Sólo piloto = `false/true`, Encendido = `true/true`.)
- [x] `/admin`: selector de tres estados en las banderas que admiten piloto + "Bodegas en piloto"
      (agregar desde la lista, quitar); el diálogo por bodega suma "Piloto".
- [x] `firestore.rules`: llaves nuevas en `appConfig/featureFlags`; `featurePilots` fuera de lo que
      el dueño toca (ya lo está; prueba que lo confirme).
- [x] `entities/payment`: tipos, `PaymentProvider`, `NormalizedPayment`, `applyPayment` (registrar
      abono, reembolso como abono negativo D-P12, contracargo marcado, idempotencia por
      `paymentEvents`), registro `getPaymentProvider(id)`.
- [x] `PAYMENT_METHODS` suma `online` ("En línea").
- [x] Adaptador `fake` (D-18.6).
- [x] Reglas cerradas para `paymentSecrets`, `oauthStates`, `paymentIntents`, `paymentEvents`.
- [x] Pruebas: resolución de banderas, `applyPayment` (abono, doble evento, reembolso parcial,
      pagado de más), reglas de las colecciones cerradas y de `featurePilots`.
- [x] `PAYMENT_METHODS` guardados suman `online`; los formularios y las rutas de abono a mano usan
      `MANUAL_PAYMENT_METHODS` (nadie registra "En línea" a mano). Venta y cotización suman
      `paymentAlert` (pagado de más, pagado a algo cancelado, reembolso, contracargo) y el ticket
      `payment` (lo escribe sólo el servidor).
- [x] Commit `feat(fase-18.1): piloto por bodega y capa de proveedores de pago` (1-dic-2026).

## Bloque 18.2 · Conectar Mercado Pago

- [x] Adaptador `mercadopago`: `authorizeUrl` (PKCE S256, `platform_id=mp`, `state`),
      `exchangeCode`, `refresh` (guardar el par rotado en la misma transacción), errores legibles
      (lección FIX-1944).
- [ ] **Del titular, antes del piloto:** probar en sandbox el canje y la renovación (desde la nube
      no hay credenciales ni salida a Mercado Pago). El adaptador sigue la API documentada
      (`/oauth/token` con `code_verifier`, `/users/me`, `/v1/orders`, `/v1/orders/{id}`) y
      sus pruebas simulan `fetch`; lo que difiera en sandbox se corrige aquí.
- [x] Cifrado de tokens con `PAYMENTS_TOKEN_KEY` y `keyVersion`.
- [x] Rutas `/api/payments/[provider]/connect | callback | disconnect` con chequeo de **rol propio en
      esa ubicación** (D-P3: el dueño no conecta la cuenta de un punto).
- [x] `paymentAccounts/{loc}` (lee sólo el admin de esa ubicación); el espejo "cobra en línea"
      (D-P7) va en `paymentStatus/{loc}.onlineEnabled` (**D-18.7**, abajo), no en `storefronts`.
- [x] **D-P14:** al quitar a un miembro o bajarle el rol (rutas de equipo existentes) y al archivar
      un punto, si es quien conectó, desconectar en la misma transacción.
- [x] Pestaña Cobro: opción "Mercado Pago" con conectar, estado (Activa · Reconectar ·
      Desconectada), correo de la cuenta, desconectar con confirmación, y "Cómo funciona" (contenido
      de la guía montado en el panel para el piloto, §9.5).
- [x] Marca "Cobra en línea" (y "Datos de pago") para el dueño en Puntos; en Cobro, sí/no para
      quien no es admin de esa ubicación. Tiendas es por ubicación activa: no hace falta otra marca.
- [x] Variables: `MP_CLIENT_ID`, `MP_CLIENT_SECRET`, `MP_WEBHOOK_SECRET`, `PAYMENTS_TOKEN_KEY` en
      `.env.example` y en el runbook (mismo commit). Nunca en `apphosting.yaml`.
- [x] Pruebas de servidor: conectar sólo el admin de esa ubicación; el dueño rechazado en un punto;
      `state` usado o vencido; D-P14 desconecta; reglas de `paymentAccounts`.
- [x] Sin credenciales de Mercado Pago, fuera de producción "Conectar" usa el proveedor simulado
      (D-18.6) y sin `PAYMENTS_TOKEN_KEY` cifra con una llave fija de desarrollo (versión 0).
- [x] Commit `feat(fase-18.2): conectar mercado pago por ubicacion` (1-dic-2026).

## Bloque 18.3 · Cobro al confirmar, webhook y legales (cierra lo necesario para el piloto)

- [x] (1-dic-2026) `POST /api/payments/checkout`: intento por el saldo de una venta o cotización; monto editable
      hacia abajo, nunca arriba (D-P13); orden de Checkout Pro (D-18.8) sin `marketplace_fee`, con
      `external_reference`, `config.online` de regreso al seguimiento en el dominio de la tienda,
      vence a 48 h.
- [x] (1-dic-2026) `POST /api/payments/[provider]/webhook`: 200 rápido, consulta el pago, valida, `applyPayment`;
      `x-signature` si existe el secreto. Abono `online` con `reference = id del pago` y
      `byName = "Mercado Pago"`.
- [x] (1-dic-2026) Reembolsos y contracargos (D-P12): abono negativo y aviso en la venta; no se cancela sola.
- [x] (1-dic-2026) Botón "Cobrar en línea" y "Copiar enlace" en venta, ticket y cotización (D-P8); chip de pago
      en el tablero; "Pagar $X" y "Pagado" en el seguimiento; push al punto al pagarse.
- [x] (1-dic-2026) Cancelar venta o cotización con intento abierto lo marca `expired`.
- [x] (1-dic-2026) Legales: términos (Runa Stock no es parte de la compraventa, no recibe ni retiene, comisión 0,
      reembolsos/contracargos/CFDI del vendedor; Mercado Pago es tercero) y aviso de privacidad
      (vinculación con Mercado Pago: id, correo, token cifrado). `LEGAL_TERMS_VERSION` nueva.
- [x] (1-dic-2026) Pruebas de servidor: webhook con referencia de otra bodega, cobrador distinto o monto distinto
      no cambia nada; evento repetido no duplica; reembolso parcial; checkout con monto mayor al
      saldo → 400; bandera apagada → 404 en checkout pero el webhook sigue.
- [ ] e2e con el proveedor `fake`: conectar, cobrar al confirmar, pagado. (Pendiente: el flujo
      completo se cubre en `tests/server-routes/online-checkout.test.ts` y en la siembra.)
- [x] (1-dic-2026) Sección en `docs/PRUEBAS-MANUALES.md` con el plan de piloto (§9.7 del análisis).
- [x] (1-dic-2026) Commit `feat(fase-18.3): cobro en linea al confirmar con mercado pago`.
- [ ] **Del titular:** aplicación en Mercado Pago (PKCE, `offline_access`, redirect), usuarios de
      prueba, variables en App Hosting, deploy de reglas, release y poner la bandera en "Sólo piloto"
      con su bodega y la de Charly.

## Bloque 18.4 · Envíos (pestaña Entrega)

- [x] (2-dic-2026) `storefronts.fulfillment` (recoger y envío; `costMode` fijo, gratis desde, aparte) escrito por
      `/api/storefront`; pestaña **Entrega** propia (D-P10).
- [x] (2-dic-2026) Carrito: elegir recoger o envío, dirección, costo calculado en el servidor.
- [x] (2-dic-2026) Ticket con `fulfillment`; "En camino" en el seguimiento cuando es envío; campo "Paquetería y
      guía".
- [x] (2-dic-2026) Venta: línea "Envío" en `extraLines` (abierta a ventas de ticket); reportes: **ingreso por
      envíos** aparte, fuera de la utilidad por producto (D-P11).
- [x] (2-dic-2026) Aviso de privacidad: dirección de entrega.
- [x] (2-dic-2026) Pruebas: costo alterado desde el cliente no se respeta; utilidad sin el envío.
- [x] (2-dic-2026) Commit `feat(fase-18.4-18.5)` (14fa5e3, junto con 18.5). La tienda calcula el
      envío para enseñarlo; el servidor lo vuelve a calcular. Entrega va en su propia pestaña con
      la bandera de cobro en línea (D-18.9).

## Bloque 18.5 · Cobro al pedir en la tienda

- [x] (2-dic-2026) Pestaña Cobro: "¿Cuándo se cobra?" (al confirmar / al pedir) y casilla "Aceptar OXXO y
      efectivo" (D-P9).
- [x] (2-dic-2026) `POST /api/storefront/order`: total en servidor con `publicListings` y envío, intento con
      `orderDraft`, vence a 30 min (o 3 días con OXXO).
- [x] (2-dic-2026) `applyPayment` para pedidos: al aprobarse, en una transacción crea la venta (misma lógica que
      `/api/sales`, asignaciones del punto), el abono y el ticket ligado; aviso si dejó existencia
      negativa; `pending` con OXXO crea el ticket "Esperando pago"; vencido lo cancela.
- [x] (2-dic-2026) Correos al admin y a ventas de la ubicación + push; correo al cliente si dejó.
- [x] (2-dic-2026) Pruebas: carrito alterado, pago aprobado dos veces, existencia insuficiente avisa y no
      bloquea, OXXO pendiente → aprobado y → vencido.
- [x] (2-dic-2026) Mismo commit que 18.4 (14fa5e3). Caja simulada con "Pagar en OXXO" para probar
      pendiente → pagado o vencido sin Mercado Pago.

## Bloque 18.6 · Guía pública, landing y cierre

- [x] (2-dic-2026) Guía: módulo "Cobro en línea con Mercado Pago" con todo lo sensible (§9.6 del análisis:
      responsabilidades, quién conecta, comisiones, al confirmar vs al pedir, anticipos, OXXO,
      reembolsos paso a paso, contracargos, envíos, conexión vencida, preguntas frecuentes).
- [x] (2-dic-2026) Guía y landing gobernadas por la bandera **global** (`"use cache"` + `cacheTag` invalidado al
      guardar banderas); apagada, el módulo no se lista y su URL da 404.
- [x] (2-dic-2026) Landing: sección "Cobra en línea con Mercado Pago" y renglón en funciones.
- [x] (2-dic-2026) Exportar bodega: qué ubicaciones cobran en línea y abonos "En línea"; nunca secretos.
- [x] (1-dic-2026) Eliminar bodega o cuenta desde `/admin` borra secretos e intentos (y
      `seed:borrar`/`seed:*` también).
- [x] (2-dic-2026) `ARCHITECTURE.md`, `CLAUDE.md`, runbook (§1 variables y pasos de la aplicación de Mercado
      Pago).
- [x] (2-dic-2026) Commit `feat(fase-18.6)` (a18ad42). El piloto lee la misma página en el panel
      ("Cómo funciona" de Cobro y la ayuda de Cobro y Entrega).
- [x] (2-dic-2026) `seed:presentacion`: Plaza con entrega, cobro al pedir y OXXO, un envío pagado
      con guía, un OXXO esperando pago y un pedido confirmando pago. `seed:e2e` y
      `e2e/cobro-al-pedir.spec.ts`: pedido con envío → caja simulada → pagado → venta ligada y guía.

## Cierre de cada bloque

- [ ] `npm run build` · `npm run lint` (techo 0) · `npm run format:check` · `npm run test` ·
      `npm run test:rules` si cambian reglas — los corre Elias.
- [ ] Tokens de `DESIGN_SYSTEM.md`; montos y folios en Geist Mono; spring; móvil primero;
      confirmación en desconectar y en cancelar con pago.
- [ ] Queda abierto y es del titular: deploy de reglas, variables en App Hosting, release.
