# Arquitectura · Runa Stock

> Versión inicial (Fase 0, 29-nov-2026). Se actualiza en cada fase que cambie el modelo, las reglas
> o el flujo de escritura. El detalle del dominio vive en `docs/PLAN-V1.md` §4.

## 1. Stack

| Pieza       | Versión / servicio                                                               |
| ----------- | -------------------------------------------------------------------------------- |
| Framework   | Next.js 16.4.6 (App Router, Turbopack, `cacheComponents`), React 19.3.0          |
| Estilos     | Tailwind 4.3.3 (`@tailwindcss/turbopack`), shadcn (`radix-ui`), `tw-animate-css` |
| Datos       | Firebase Web SDK 12 (Auth, Firestore, Storage, App Check), Admin SDK 14          |
| Estado      | React Query 5 (lecturas cacheadas), Zustand 5 (estado de UI/sesión)              |
| Formularios | react-hook-form 7 + Zod 3                                                        |
| Hosting     | Firebase App Hosting (Cloud Run), backend `runa-stock`, proyecto `runa-stock`    |
| Pruebas     | Vitest 4 (jsdom), `@firebase/rules-unit-testing` + emuladores, Playwright        |

Sin Cloud Functions, sin Stripe, sin Sentry, sin correo.

## 2. Capas (FSD)

```
src/
  app/        rutas, layouts, providers (theme, query)
  widgets/    bloques compuestos
  features/   casos de uso
  entities/   modelos y APIs por entidad (feature-flags hoy)
  shared/
    api/      firebase (cliente + App Check), firebase-admin, firestore (fábrica CRUD),
              storage, query-client
    lib/      utils, money, currency, format, logger, phone, whatsapp, slugify,
              exportToCsv, color-scheme, app-version, firestore-errors, verifyRequestUser
    hooks/    useMediaQuery, useNetworkStatus
    ui/       primitivos shadcn
```

ESLint (`eslint.config.mjs`) prohíbe importar de una capa superior y prohíbe el SDK de cliente en
archivos de servidor (`server.ts`, `server/**`, `route.ts`), regla FIX-2018.

## 3. Tenancy

```
users/{uid}                 identidad, roles de plataforma, status
workspaces/{wid}            Bodega (wid == uid del dueño), status: pending | active | suspended
  /branches/{branchId}      Punto
  /members/{uid}            access: { [locationId]: role }, locationIds: [...]
domains/{hostname}          → workspaceId (sólo super admin)
usernames/{slug}
storefronts/{wid}__{locationId}
appConfig/featureFlags      requireWorkspaceApproval (D-9), ...
```

Todo cuelga de `workspaces/{wid}` exactamente un nivel abajo; la ubicación es un **campo**
(`locationId`), nunca un nivel más de anidación. Detalle en el plan §4.1.

## 4. Escritura: cliente vs. servidor

- **Cliente** (SDK web + `firestore.rules`): catálogo, proveedores, clientes, solicitudes, borradores
  de cotización, configuración. Usa `createWorkspaceSubcollectionApi` (sin contadores de plan).
- **Servidor** (`/api/*`, Admin SDK, transacción): todo lo que mueve inventario o dinero. Esas
  colecciones (`stock`, `stockMovements`, `branchLedger`, `unitCosts`, `sales`) quedan
  `allow write: if false` en reglas. Las rutas autentican con `authorizeRequest` (ID token en
  `Authorization: Bearer`, rechaza cuentas suspendidas) y se prueban en `tests/server-routes/`.

## 5. Reglas (estado actual)

Todo lo que no se abre explícitamente queda cerrado (`match /{document=**}` con `if false`).

- **Fase 1** (`tests/firestore-rules/identity.test.ts`, `workspaces.test.ts`):
  - `users/{uid}`: cada quien lee el suyo (aunque esté suspendido, para ver el aviso); el super
    admin lee y lista. Alta sin roles y `active`, con el username reservado a su nombre. El dueño
    sólo edita `displayName` y la aceptación legal. Roles y estado: sólo servidor.
  - `usernames/{slug}`: lectura pública por id, sin listado; sólo se reserva antes de tener perfil.
  - `workspaces/{wid}`: el dueño activo lee su bodega en cualquier estado; la crea `pending` (o
    `active` si `requireWorkspaceApproval` está apagado); edita sus ajustes sólo si está
    `active`. Estado y sellos: sólo servidor. Nombre y enlace (Ajustes 5): sólo servidor, por
    `/api/workspace/identity` (un cambio del dueño, `identityChangeCount`) o por el super admin;
    el enlace viejo queda en `usernames/` como alias (`aliasOf`) de la misma bodega.
    Subcolecciones cerradas hasta la Fase 2.
  - `appConfig/featureFlags`: lectura pública; escritura del super admin, sólo booleanos conocidos.
- **Fase 2** (`tests/firestore-rules/branches-members.test.ts`): helpers `myMember`,
  `canUseWorkspace`, `roleAt`, `canAccessLocation`, `isMainAdmin`. `branches`: los ve quien trabaja
  en la principal o en ese punto; alta y edición de datos sólo admin de la principal; estado por
  `/api`. `members` e `invites`: lectura acotada, escritura sólo por `/api/workspace/members`.
- **Fase 3** (`tests/firestore-rules/catalog.test.ts`): helpers `canEditCatalog` (admin u
  operaciones de la principal), `canPriceCatalog` (admin o ventas de la principal) y `canSellAt`
  (admin o ventas de esa ubicación).
  - `products`: lectura a toda la gente activa de la bodega; alta y edición `canEditCatalog`, con
    `barcodes` intocable desde el cliente (nace `[]`), centavos enteros y máximo 6 fotos.
  - `people` (Ajustes 3, `tests/firestore-rules/people.test.ts`; antes `suppliers`,
    `customers` y `contacts`): una ficha por persona con banderas `customer` (+
    `customerLocationIds`, la lista de dónde compra; las fichas de antes traen
    `customerLocationId`), `supplier` (+ `supplierType` vendor | repair), `manager` y `partner`,
    y `phoneKey` (los últimos 10 dígitos). El admin de la principal ve y edita todo. Un proveedor
    lo lee la gente de la principal y lo editan admin y operaciones de la principal (sólo sus
    campos de proveedor). Un punto no lee el Directorio (séptima tanda). Las consultas filtran por
    igualdad sobre las banderas para que la regla sea probable.
  - `customerLinks/{locationId}__{personId}` (séptima tanda, `people.test.ts`): el cliente en una
    ubicación, con sus propios teléfono, correo, dirección, notas y descuento; el nombre es el de
    la ficha. Lo leen admin y ventas de esa ubicación y el admin de la principal; quien vende ahí
    edita sus datos y lo archiva, nunca `name`, `personId` ni `locationId`. Lo crea
    `POST /api/customers` (reconoce un teléfono que ya existe y suma la ubicación a esa ficha) o el
    admin de la principal desde el Directorio. Ventas y cotizaciones leen el vínculo de su
    ubicación: un punto sólo vende a sus clientes. `preferred` (Fase 27, sí/no) marca al cliente
    preferente; lo edita quien edita el descuento.
  - `productPricing/{productId}`: `directPriceCents` (precio preferente desde la Fase 27) y el
    mayoreo `wholesalePriceCents` + `wholesaleMinQty` (los dos o ninguno, desde 2 piezas,
    `isValidWholesale`), lectura y escritura `canPriceCatalog` (`catalog.test.ts`).
  - `locationPrices/{locationId}__{productId}` (Ajustes 5): precio de venta del punto. Lo leen la
    gente del punto y la principal; lo escriben admin y ventas de ese punto (nunca `main`), entero
    entre 0 y 100,000,000 y con la llave que coincide con sus campos. La vitrina lo usa como precio.
    Desde la sexta tanda es por condición: la buena conserva ese id y no lleva `condition`; nueva
    (Fase 26), con detalle, reparable, merma y para piezas van en `…__{productId}__{condition}` con
    el campo, que no cambia al actualizar. Lo que está en reparación no lleva precio.
  - `productCosts/{productId}`: `avgCostCents`, lectura sólo admin de la principal, escritura
    sólo servidor (Fase 4).
  - `barcodeIndex/{code}`: cerrado; lo mantiene `POST /api/catalog/barcodes` en transacción.
- **Fase 4** (`tests/firestore-rules/inventory.test.ts`): `purchaseOrders` (sólo admin de la
  principal), `purchaseOrderViews` (espejo sin costos, admin u operaciones de la principal),
  `stock` y `units` (por `locationId`), `unitCosts` y `stockCostLayers` (admin de la principal),
  `stockMovements` (gente de la principal). Todo `write: false`: lo escribe `/api/inventory/*` en
  transacción. `serialIndex` y `counters` cerrados. `products.hasStock` (servidor) congela
  `serialized`.
- **Fase 5** (`tests/firestore-rules/repairs.test.ts`): `stock` y `units` los lee toda la gente de
  la principal (inventario global, D-5.1) o quien tenga acceso a su `locationId`. `repairs` (con
  lo que cobró el técnico) sólo admin de la principal; `repairViews` (espejo sin costo) admin u
  operaciones; `movementCosts` (costo de bajas y pérdidas) sólo admin. Todo `write: false`: lo
  escriben `/api/inventory/{reclassify,write-off,repairs}` en transacción.
- **Fase 6** (`tests/firestore-rules/transfers.test.ts`): `transfers` los lee la gente de la
  principal o del punto destino (`toLocationId`); `branchPrices` (último precio por punto) sólo
  `canPriceCatalog`. `branches.defaultDiscountPct` (entero 0-100, descuento sobre el precio de la bodega, Ajustes 4;
  `defaultMarkupPct` queda heredado y se escribe `null`) editable por el admin de la principal. Todo
  `write: false`: lo escribe `/api/transfers/*` en transacción.
- **Fase 7** (`tests/firestore-rules/sales.test.ts`): `sales` las lee quien vende en su
  `locationId` (admin o ventas) y el admin de la principal; `saleCosts` (costo de lo vendido) sólo
  el admin de la principal. Todo `write: false`: lo escribe `/api/sales/*` en transacción.
- **Fase 8** (`tests/firestore-rules/quotations.test.ts`): `quotations` las lee quien cotiza en su
  `locationId` (admin o ventas) y el admin de la principal. `write: false`, también el borrador:
  lo escribe `/api/quotations/*` en transacción (D-8.6).
- **Fase 9** (`tests/firestore-rules/ledger.test.ts`): `branchLedger` y `branchBalances` los lee
  el admin o ventas de la principal y el admin del punto dueño (`canReadLedger`). Todo
  `write: false`: lo escriben `/api/ledger/*`, `/api/transfers/*` y `/api/sales/*` en transacción.
- **Fase 12** (`tests/firestore-rules/storefronts.test.ts`): `storefronts/{wid}__{loc}` lo lee la
  gente de esa ubicación (lo escribe `/api/storefront`); `publicListings` cerrado (lo lee y escribe
  sólo el servidor). `workspaces/{wid}/tickets`: alta anónima validada (`isValidNewTicket`: forma,
  tienda abierta, bodega activa); lectura sólo de la gente de esa ubicación y cambio de estado por
  quien vende ahí, sin tocar terminales ni lo que liga el servidor. Cada ubicación es independiente
  (1-dic-2026): la principal no ve ni mueve los de los puntos; el dueño sí, por ser admin en todas.
  Un solo camino por ticket: `delivered` sólo con `saleId` (la venta descuenta) y `cancelled` sólo
  sin `saleId` ni `quotationId`; el que va con cotización se cancela por
  `/api/tickets/{id}/cancel`, que la rechaza en la misma transacción. Fase 18.4: además del
  estado, quien vende ahí escribe `shippingTracking` (paquetería y guía, texto ≤ 120 o nada); el
  alta anónima no puede traer `fulfillment`, `orderIntentId`, `payment` ni `shippingTracking` (los
  pedidos con envío o cobro al pedir los crea `/api/storefront/order` con Admin SDK).
- **Fase 13** (`tests/firestore-rules/workspaces.test.ts`): `workspaces/{wid}.theme` no lo escribe
  ningún cliente; lo pone `/api/workspace/theme` (dueño o admin de la principal), que también
  fusiona `settings.labels`. La tienda pública lo lee de la bodega con el Admin SDK.
- **Fase 14** (`tests/firestore-rules/domains.test.ts`): `domains/{hostname}` lo lee y escribe
  sólo el super admin, con forma validada y sin borrar. `src/proxy.ts` lo lee con el Admin SDK
  (caché de 60 s) y reescribe el dominio propio a `/{slug}/…`; `/login` → `/{slug}/acceso`.
- **Fase 11** (`tests/firestore-rules/branch-requests.test.ts`): `branchRequests` las lee la gente
  de la principal o del punto (`branchId`). Las crea la gente del punto para su punto, a su nombre,
  `open` y sin respuesta ni asignación ligada. Admin o ventas de la principal las contestan o dicen
  que no (`answered`/`declined`, sólo esos campos, mientras sigan abiertas). `fulfilled` y
  `transferId` sólo los pone `/api/transfers` al enviar la asignación que la surte. Sin borrar.
- **Fase 15** (`tests/firestore-rules/workspaces.test.ts`): `workspaces/{wid}.featureOverrides` no
  lo escribe ningún cliente (ni el super admin); lo pone `/api/admin/workspaces/{wid}/features`. Las
  rutas lo resuelven encima de `appConfig/featureFlags` (D-15.1).
- **Fase 16** (auditoría): `barcodeIndex`, `serialIndex`, `counters` y `publicListings` con `match`
  explícito `if false`. `tests/audit/rules-coverage.test.ts` exige que cada colección usada en
  `src/` tenga su `match` y su prueba.
- **Ajustes 3** (`people.test.ts`, `inventory.test.ts`, `identity.test.ts`): `people.location`
  (`{lat, lon, label}`, opcional, lo elige quien edita los datos comunes de la ficha);
  `pushLog` cerrado (`if false`, lo escribe el servidor); `users.pushTokens` no lo escribe ningún
  cliente (lo guarda `/api/push/tokens`, máximo 10 por persona).
- **Fase 2 · correo** (`inventory.test.ts`): `emailLog` y `emailUsage` bajo la bodega, cerrados
  (`if false`); los escribe `sendWorkspaceEmail` con Admin SDK y se borran con la bodega.
- **Fase 17** (`tests/firestore-rules/payment-details.test.ts`): `paymentDetails/{locationId}`
  (CLABE, tarjeta, link e instrucciones de cada ubicación) lo leen admin y ventas de esa ubicación;
  en un punto, nunca el dueño (D-17.3). `paymentStatus/{locationId}` (sólo `enabled`) lo lee quien
  tenga acceso a la ubicación, el dueño incluido. Ambos `write: false`: los escribe
  `/api/payment-details` (admin de esa ubicación; en un punto por acceso propio, como
  `pdfSettings/{branchId}`), que revisa la CLABE con su dígito verificador. El seguimiento público
  los lee con el Admin SDK y sólo los muestra con saldo (D-17.4). Bandera `enablePaymentDetails`.
- **Fase 20** (`tests/firestore-rules/messaging.test.ts`, `storefronts.test.ts`):
  `messageSettings/{locationId}` (los textos de WhatsApp de la ubicación) lo lee quien tenga acceso
  a la ubicación y no lo escribe ningún cliente: lo guarda `/api/message-settings` (admin de esa
  ubicación; en un punto por acceso propio, como los datos de pago). `sharedDocs/{token}` (enlace
  público a una nota o cotización: `workspaceId`, `kind`, `docId`, `locationId`, `revokedAt`) queda
  cerrado (`if false`): lo crean y revocan `/api/shared-docs` y `/api/shared-docs/revoke`, y lo lee
  la página `/{slug}/doc/{token}` con el Admin SDK. `shareToken` y `shareLog` (venta, cotización y
  ticket) los escriben sólo esas rutas y `/api/share-log`. El alta anónima del ticket acepta
  `whatsappOptIn` (sí/no, opcional). Borrar la bodega borra sus `sharedDocs`.
- **Fase 21** (`tests/firestore-rules/payment-terminals.test.ts`): `paymentTerminals/{locationId}`
  (la terminal Point Smart ligada: id, nombre corto, modo, sucursal y caja; sin secretos) lo lee
  quien tenga acceso a la ubicación (para enseñar "Cobrar con terminal") y no lo escribe ningún
  cliente: lo ligan y olvidan `/api/payments/terminals` (admin de esa ubicación, como la cuenta de
  Mercado Pago). Desconectar la cuenta la borra. `pointCharge` (venta y cotización) y los intentos
  `channel: "point"` los escriben sólo `/api/payments/terminal*` y el webhook.
- **Fase 22** (`tests/firestore-rules/payment-settlements.test.ts`): `paymentSettlementRuns/{locationId}`
  (el último reporte de liberaciones pedido) y `paymentSettlements/{id}` (cada renglón liberado:
  bruto, comisión, impuestos, neto, fecha de depósito y, si es de Runa, intento y folio) los lee
  sólo el admin de esa ubicación (en un punto, ni el dueño), como la cuenta; la consulta filtra por
  `locationId`. Los escribe `/api/payments/settlements`. `refundLog` (venta y cotización) lo
  escribe sólo `/api/payments/refund`.
- **Fase 23**: sin reglas nuevas. El catálogo para Meta y Google (`/{enlace}/catalogo.xml` y
  `/{enlace}/p/{punto}/catalogo.xml`) lo arma el servidor con el Admin SDK desde `publicListings` y
  `products` (sólo marca, modelo y códigos GTIN válidos; nunca costos ni notas) y sólo responde en
  el dominio propio de esa bodega.
- **Fase 24** (`tests/firestore-rules/stock-alerts.test.ts`): `stockAlertSettings/{locationId}`
  (`minimums: { productId: n }`) lo lee quien puede entrar a esa ubicación y lo escribe sólo
  `/api/inventory/minimums` (admin y ventas de la ubicación). `lowStockAlerts/{wid}__{loc}__{producto}`
  (colección de primer nivel: cada cruce del mínimo pendiente de ir en el correo de la mañana) queda
  cerrada; la escriben las rutas que bajan existencias y la lee `/api/cron/low-stock` (Cloud
  Scheduler con `CRON_SECRET`). `users/{uid}.alertPrefs` lo escribe `/api/account/alert-prefs`. El
  reporte para el contador no abre nada: sale de lo que Reportes ya lee.
- **Fase 25** (`tests/firestore-rules/campaigns.test.ts`): `customerLinks.marketing` (permiso de
  promociones por correo) no lo escribe ningún cliente (ni al crear ni al editar); lo escriben
  `/api/customers/marketing`, el pedido de la tienda, `/api/unsubscribe/{token}` y el webhook de
  Resend. `campaigns/{id}` lo lee el admin de esa ubicación (consulta por `locationId`) y
  `campaignUsage/{AAAA-MM}` (correos del mes contra `workspaces/{wid}.campaignMonthlyLimit`, que
  pone sólo el super admin) la gente de la bodega; los escribe `/api/campaigns`.
  `platformAnnouncements` (novedades) lo lee sólo el super admin. `marketingUnsubscribes` y
  `campaignDeliveries` (raíz) son sólo del servidor y se borran con la bodega.
- `storage.rules` (`tests/storage-rules/`): `workspaces/{wid}/branding/*` (logo: sube y borra el
  admin de la principal, lo ve la gente de la bodega; la tienda usa la URL con token),
  `workspaces/{wid}/purchaseOrders/{id}/*` (sube el
  admin de la principal, ven admin y operaciones) y `workspaces/{wid}/products/{productId}/*` abierto
  (lectura a la gente activa de la bodega, subida y borrado `canEditCatalog`, imagen PNG/JPEG/WEBP
  ≤ 2 MB, sin sobrescribir). Los permisos se leen de Firestore con `firestore.get`. Todo lo demás
  cerrado (`closed.test.ts`).
- **Fase 19** (`identity.test.ts`, `module-blocks.test.ts`): `users/{uid}.blockedModules` (módulos
  que el super admin le apaga a una cuenta, en todas sus bodegas) no lo escribe ningún cliente; lo
  pone `/api/admin/users/{uid}/modules`. `moduleOpen(m)` (sin lecturas extra: reutiliza
  `myUser()`) cierra las escrituras de cliente de su módulo (`products`, `productPricing`,
  `locationPrices`, `customerLinks`, `people` de proveedor, `branches`, `pdfSettings`,
  `pdfConditions`, `tickets`, `branchRequests`) y las lecturas de `tickets` y `branchRequests`.
  Las lecturas que usan varios módulos (ventas, cuenta corriente, inventario, catálogo) no se
  cierran (D-19.3). El super admin lee todo por su rol.
- Matriz de visibilidad §9.2: `entities/team/model/permissions.ts`. Una sola decisión de módulo
  (bandera global y de bodega, cuenta y rol) en `entities/module-access` (`resolveModuleBlock`,
  `useModuleAccess`): la usan el menú, `ModuleGuard`, Ajustes, Inicio y, en servidor,
  `guardInventory({ module })` y `assertModuleOpen` (403 con `code: "module-blocked"`).

### Identidad y alta de cuenta

`SessionProvider` corre `ensureAccount` (`features/auth`) en cada inicio de sesión: reserva el
username, crea `users/{uid}` y `workspaces/{uid}`, y llama a `POST /api/account/bootstrap`, que
sólo para `INITIAL_ADMIN_EMAIL` con correo verificado pone `roles: ['admin']` y aprueba su bodega.
`authorizeRequest` (`shared/lib/verifyRequestUser.ts`) responde 403 a una cuenta suspendida en toda
ruta `/api`. Aprobar, suspender y reactivar bodegas o cuentas va por
`/api/admin/workspaces/{wid}/status` y `/api/admin/users/{uid}/status` (sólo super admin); el estado
de la bodega se copia a `members/{uid}.workspaceStatus` en el mismo batch (D-1.4).
Eliminar una cuenta o una bodega completa también es sólo del super admin:
`DELETE /api/admin/users/{uid}` y `DELETE /api/admin/workspaces/{wid}` (con `GET` de vista previa),
lógica en `features/admin/server` (la comparte `npm run seed:borrar`). Ambas exigen el correo o el
enlace escrito tal cual; la UI baja antes la exportación (`/api/admin/users/{uid}/export` o
`/api/workspace/export`). No se borra uno mismo, otro super admin ni la bodega de uno; el dueño de una
bodega se va con ella; una cuenta que sigue en otra bodega sólo pierde ésta. El historial guarda el
nombre congelado (`soldByName`, `actorName`…), así que no se rompe.

El panel de una bodega vive en `/{slug}/…` (`app/[slug]/(private)`): `AuthGuard` → `WorkspaceGate`
(resuelve el slug, muestra "en revisión", "suspendida" o "sin acceso") → `AppLayout`. El super admin
tiene `/admin`.

## 6. Lecturas y caché

- React Query con `staleTime` de 60 s; la fábrica CRUD invalida la caché de su subcolección tras
  cada escritura. `subscribe` sólo donde el tiempo real se justifica.
- Firestore con caché persistente multi-pestaña (lectura). **Sin cola offline de escrituras**
  (D-4): la app requiere conexión.
- `permission-denied` se registra y no se le anuncia al usuario (FIX-2512): es un defecto nuestro.

## 7. Observabilidad

`shared/lib/logger.ts`: en desarrollo, salida con sitio de llamada. En producción (fase 2, sin
proveedor externo, `docs/ANALISIS-LOGS-Y-CORREOS.md`):

- **Servidor:** una línea JSON por error con el formato de Error Reporting
  (`shared/lib/error-event.ts`, `@type: ReportedErrorEvent`, servicio `runa-stock-server`, versión
  de `package.json`, etiqueta `workspaceId`). `src/instrumentation.ts` (`onRequestError`) cubre lo
  que nadie atrapó.
- **Navegador:** `shared/lib/client-error-sink.ts` junta los errores del logger, de `error.tsx`,
  `global-error.tsx` y de `window` (`app/providers/error-listener.tsx`) y los manda a
  `POST /api/client-errors` (pública, con topes de tamaño y por IP), que los escribe igual con el
  servicio `runa-stock-web`. Los stacks llegan minificados; el contexto del logger dice qué falló.
- `/admin` → Pruebas: comprobaciones de salud sin pasar por un flujo (registro de errores, correo,
  Firestore desde el servidor). Una prueba nueva es una entrada en `features/diagnostics`.

Nunca se registran payloads con datos de clientes de una bodega.

## 7.0 Correo (fase 2)

Resend por su API REST con `fetch` (`shared/api/email/server.ts`, sin SDK). `RESEND_API_KEY` es un
secreto de App Hosting; sin ella no se envía nada y la operación sigue. Remitente
`stock@runaforge.app` con nombre "{Bodega} vía Runa Stock" y `Reply-To` de quien actúa.
`sendWorkspaceEmail` lleva la cuenta diaria por bodega (`emailUsage`), aplica el tope opcional `EMAIL_DAILY_LIMIT_PER_WORKSPACE` (sin definir = sin tope; el Free de Resend se comparte con Runa Forge) y deja bitácora en `workspaces/{wid}/emailLog`. Correos hoy: invitación al equipo,
bodega aprobada y, si quien pide en la tienda deja su correo (`tickets.customerEmail`, opcional),
pedido recibido, listo y cancelado (`entities/ticket/api/customer-email.server.ts`). Esos tres salen
de `/api/push/notify` (eventos `ticket` y `ticket-status`) y de la ruta de cancelar, y sólo si el
ticket tiene correo, el estado coincide y el cambio es de los últimos 10 minutos; el id fijo de la
bitácora (`ticket-listo__{id}`) evita repetirlos. Remitente "{Tienda} vía Runa Stock", `Reply-To`
el correo público del punto que atiende (`pdfSettings/{branchId}`, 1.1.6) o, sin él, el de la bodega
(`pdfSettings/main`). `/admin` → Pruebas manda cualquier plantilla
con datos de ejemplo sólo al super admin. Plantillas en `shared/api/email/layout.ts` (HTML de
tablas, sin `react-email`). Cada correo de una bodega lleva su marca (`emailBrandFromWorkspace`): el logo de
`theme.logoUrl` como imagen por su URL pública de Storage (con token, nunca adjunto) o su nombre en
texto si no hay logo, y el botón con `theme.primary` ajustado a contraste sobre blanco.

## 7.1 Mapa y avisos push (Ajustes 3, como Runa Forge)

- **Mapa**: `GET /api/geocode` (con sesión, 60 búsquedas por hora por persona) consulta Nominatim
  con un `User-Agent` propio y caché de un día; `shared/ui/static-map.tsx` pinta teselas de
  OpenStreetMap (`img-src https://tile.openstreetmap.org`) con la atribución. Sin librería de
  mapas ni llave.
- **Avisos push**: FCM con la llave pública `NEXT_PUBLIC_FIREBASE_VAPID_KEY` (sin ella no hay
  campana). Cada dispositivo registra `public/sw.js` y guarda su token por `/api/push/tokens`. Los
  manda `entities/push/server.ts` con el Admin SDK: pedido de la tienda, solicitud y su respuesta
  (por `POST /api/push/notify`, pública pero que lee el documento, exige que sea reciente y avisa una
  vez por hecho en `pushLog`), asignación enviada (`/api/transfers`) y cotización aprobada
  (`/api/quotations/{id}/approve`). Destinatarios por rol y ubicación (`pickRecipients`), nunca
  quien hizo la acción. El payload va en `data`: con la app al frente sale como toast, si no, como
  notificación del sistema. Un aviso que falla no tumba la operación.

## 8. Seguridad de transporte

`next.config.ts` manda CSP, HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy` y COOP
`same-origin-allow-popups` (login con Google por popup). App Check con reCAPTCHA Enterprise, monitor
primero y enforce después (`docs/RUNBOOK-PRODUCCION.md`).

## 9. PWA, marca y capturas

- **Instalable**: `src/app/manifest.ts` (`start_url: /login`, que con sesión lleva al panel y en un
  dominio propio es el login de esa bodega), íconos en `public/icons/` y `public/sw.js` registrado
  por `src/app/providers/pwa-register.tsx` sólo en producción. El worker **no** da modo offline
  (D-4): estáticos con Stale-While-Revalidate y, sin red, una página de "Sin conexión". `sw.js` va
  con `Cache-Control: no-cache` para que la app instalada tome la versión nueva.
- **App de la bodega en su dominio (1.2.0)**: en Marca, "App en tu dominio" genera en el navegador
  (`shared/lib/app-icons.ts`, canvas) los PNG 192, 512, maskable 512, Apple 180 y favicon 48 y los
  sube a `workspaces/{wid}/branding/` (misma regla que el logo); `theme.appIcon` y `theme.appName`.
  En su dominio, `src/proxy.ts` reescribe `/manifest.webmanifest`, `/favicon.ico`, `/icon.png` y
  `/apple-icon.png` a `/api/brand/{wid}/…` (mismo origen, `Cache-Control: private`). Sin ícono ni
  nombre, se queda la de Runa Stock. Los metadatos de `/{slug}/…` (título, Open Graph, iOS) salen de
  `src/app/[slug]/layout.tsx` (1.1.10); la descripción es `theme.shareDescription` o
  "Sitio oficial de {bodega}." (1.2.3, Marca → "Al compartir tu enlace"). "Powered by Runa Stock" (`shared/ui/powered-by.tsx`) en
  tienda, login de la bodega, carga y pedidos; no se apaga.
- **Marca**: runas R + S (`BRAND_MARK_PATH` en `src/shared/ui/brand-mark.tsx`, mismo trazo en
  `public/icons/icon-mark*.svg`). `npm run icons` regenera PNG, `favicon.ico`, `icon.png` y
  `apple-icon.png` (sharp, transitiva de Next, como en Runa Forge).
- **Capturas**: `npm run capture:guide:emulators` siembra el demo en emuladores y guarda
  `public/assets/guide/*.png`; la landing y `/guia` las muestran con `AppScreenshot` (clic para
  ampliar). Si falta una, se ve "captura pendiente".
- **Escáner**: `useKeyboardWedge` (`features/scanner`) manda lo que teclee la pistola al campo de
  escaneo activo aunque no tenga el foco; en computadora el campo nace enfocado. En el teléfono no
  se enfoca solo (abriría el teclado encima de la cámara).
- **Dominio propio**: la raíz sigue siendo la tienda de la bodega (decisión de Elias, 29-nov-2026) y
  la tienda trae "Entrar" hacia `/{slug}/acceso`. La landing sólo existe en el dominio de la
  plataforma.
