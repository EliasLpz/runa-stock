# Runa Stock — Análisis y plan V1

> MODO 1 Arquitecto. Sin código. Fecha: 28-nov-2026. Sustituye a `ANALISIS-Y-PLAN-V0.md`.
> Fuentes leídas directamente:
>
> - Runa Forge: repo local, `develop` @ `1887f97` (v2.20.0): `CLAUDE.md`, `firestore.rules`,
>   `entities/team/model/permissions.ts`, `entities/feature-flags/model/schema.ts`,
>   `entities/user/model/schema.ts`, `firebase.json`, `apphosting.yaml`, árbol de `src/`.
> - Runa Stock: repo local `F:\Develop\Personal\Projects\RunaStock\runa-stock`, `main` @
>   `aae7aa3` ("Initial commit from Create Next App"), remoto `EliasLpz/runa-stock`.
>
> Lo que no se pudo verificar desde aquí va marcado **[VERIFICAR]**.

## 0. Qué cambió respecto a la V0

| Tema                                     | V0                                     | V1 (decidido por Elias)                                                                      |
| ---------------------------------------- | -------------------------------------- | -------------------------------------------------------------------------------------------- |
| Nombre                                   | Runa Lote                              | **Runa Stock** · **Bodega** · **Punto**                                                      |
| Entrada de mercancía                     | "Lotes"                                | **Órdenes de compra** con líneas por pieza **o** por caja surtida (§4.3)                     |
| Prorrateo                                | Por precio público                     | Igual, pero **solo dentro de una caja surtida**; una pieza comprada sola lleva su costo real |
| Escaneo                                  | Pistola + nativo; librería por decidir | Pistola por defecto + **botón "Usar cámara"** con librería **autorizada** (§10)              |
| Offline                                  | Abierto                                | **Fuera de alcance**: requiere conexión                                                      |
| Miembro en varias ubicaciones            | No en V1                               | **Sí en V1** (§4.1)                                                                          |
| Dinero                                   | Abierto                                | Centavos enteros en `sales`, `quotations` y `branchLedger`; `roundCurrency` en UI            |
| Repo                                     | Fork vs nuevo                          | **Repo nuevo** ya creado; se copia del core solo lo necesario (Fase 0)                       |
| Suspensión                               | Usuario/bodega/punto                   | Su propósito: **bloquear bodegas no autorizadas** y todo lo que cuelga de ellas (§9.1)       |
| Cotizaciones grandes y venta por tickets | Mencionadas                            | Detalladas como flujo propio (§4.6, §7)                                                      |

---

## 1. Resumen

- Viable al 100 % con Firebase (App Hosting + Auth + Firestore + Storage + App Check), sin Cloud
  Functions, igual que Runa Forge.
- Del core de Runa se reutiliza más o menos el 60 %. El dominio 3D se descarta entero.
- Lo nuevo de verdad son tres piezas: un **segundo nivel de tenancy** (bodega → puntos, con
  empleados en ambos), un **libro inmutable de movimientos de inventario** y una **cuenta corriente
  por punto**.
- Los dominios propios son viables. El login acotado por dominio es una puerta de experiencia; la
  seguridad sigue en `firestore.rules`.

---

## 2. Nombres (cerrado)

- **Proyecto:** Runa Stock (repo `runa-stock`).
- **Bodega:** el tenant (`workspaces/{wid}`). Tiene su propia gente: dueño, admin, ventas,
  operaciones.
- **Punto:** cada lugar que revende (`branches/{id}`), también con sus empleados que venden.
- **Bodega principal:** la ubicación `main` de la bodega. Bodega y punto son ambos **ubicaciones**
  (`locationId`), y casi todo el sistema (stock, ventas, tienda, tickets) trabaja sobre ubicaciones,
  no sobre "bodega o punto".

---

## 3. Qué se lleva de Runa Forge

### 3.1 Se copia (adaptado)

| Pieza                                                                                  | En Runa Forge                                                                    | Ajuste en Runa Stock                                                                                                                                                   |
| -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Stack                                                                                  | Next 16.3.1, React 19.2.8, Firebase 12, admin 14, App Hosting                    | El repo nuevo trae **Next 16.4.6 / React 19.3.0 / Tailwind 4.3.3**: todo lo copiado se revisa contra `node_modules/next/dist/docs/` (lo exige el `AGENTS.md` del repo) |
| FSD estricto                                                                           | `src/shared/entities/features/widgets/app`                                       | El repo nuevo tiene `app/` en la raíz: se muda a `src/` en Fase 0                                                                                                      |
| Multi-tenant                                                                           | `users/{uid}`, `workspaces/{uid}`, `members/{uid}`                               | + ubicaciones por miembro (§4.1)                                                                                                                                       |
| CRUD genérico                                                                          | `createWorkspaceSubcollectionApi` + React Query                                  | Sin `countField` (no hay topes)                                                                                                                                        |
| Invitaciones sin correo                                                                | `pending` + `accept-invite` tras `ensureUserProfile`                             | + ubicaciones y rol de destino                                                                                                                                         |
| RBAC                                                                                   | `MODULE_PERMISSIONS` + `SECTION_PERMISSIONS`                                     | Matriz nueva con alcance (§9.2)                                                                                                                                        |
| Reglas                                                                                 | helpers, match no recursivo, estados terminales                                  | Reescritas desde cero para colecciones nuevas                                                                                                                          |
| Feature flags                                                                          | `appConfig` + `assert-feature-enabled`                                           | + `featureOverrides` por bodega                                                                                                                                        |
| Venta rápida                                                                           | cajón `vaul`, Cobrado / Paga con, aviso bajo costo, `soldBy`/`soldByName`        | Precio de referencia según ubicación                                                                                                                                   |
| Órdenes de compra + WAC                                                                | `purchaseOrders`, líneas mixtas                                                  | Líneas por pieza o caja surtida (§4.3)                                                                                                                                 |
| Presupuesto → cotización inmutable                                                     | `budgets` + `quotations` con snapshot, pagos, estados terminales en reglas       | Sin costeo 3D: líneas de catálogo (§4.6)                                                                                                                               |
| Tienda + tickets                                                                       | `storefronts`, `orders` con create anónimo validado, kanban, diálogo al entregar | Una por ubicación (§7)                                                                                                                                                 |
| Theming                                                                                | `colorScheme` + acento por token, `check-color-literals`                         | Primario / secundario / acento + logo                                                                                                                                  |
| Legal                                                                                  | `LEGAL_TERMS_VERSION` + `LegalAcceptanceGate`                                    | Textos nuevos con [CONFIRMAR]                                                                                                                                          |
| Logger (solo consola), PWA, snapshots, "avisa y no bloquea", archivar en vez de borrar | —                                                                                | Sin cambios                                                                                                                                                            |
| Pruebas                                                                                | Vitest, `test:rules` con emulador, `tests/server-routes/`, Playwright 1 worker   | Sin cambios                                                                                                                                                            |
| Docs y flujo                                                                           | `docs/phases`, `historial`, `fixes`, `.claude/commands`, seed con perfiles       | Techo de lint en 0                                                                                                                                                     |

### 3.2 No se trae

Stripe, Sentry, Resend/react-email, `plan-enforcement`, trial, `archivedByPlanAt`,
`resourceCounts` con topes, CFDI/PAC, CRM, API pública y API keys, IoT, `gcodeParser`, `three`/r3f,
máquinas, filamentos, insumos, print queue, mantenimiento, motor de costeo 3D, `publicQuotations`
con pago, cron `/api/plan/enforce`, calculadora pública, testimonios, ecosistema/landing de Runa.
Como el repo es nuevo, esto no se "borra": simplemente **no se copia**. La Fase 0 trae una lista
blanca de archivos, no una lista negra.

### 3.3 Hallazgos de Runa Forge que no se copian tal cual

1. **La suspensión es solo visual.** `status: "suspended"` solo la lee
   `features/rbac/ui/ModuleGuard.tsx:65`; ni `firestore.rules` ni `verifyRequestUser` la revisan.
   En Runa Stock va en reglas y servidor desde la Fase 1 (§9.1).
2. **Los feature flags son globales** (confirmado). Se agrega override por bodega.
3. **Costo y catálogo en el mismo documento.** Aquí un punto no debe ver el costo de compra ni el
   precio que se le da a otro punto: lo que un rol no debe ver vive en otro documento (§4.2).
4. **Solo el dueño gestiona equipo** (FIX-1501, porque el admin era quien pagaba). Aquí el admin
   de un punto debe poder invitar a la gente de su punto.

---

## 4. Modelo de datos

Convención de Runa respetada: todo cuelga de `workspaces/{wid}` exactamente un nivel abajo; la
ubicación es un **campo** (`locationId`), nunca un nivel más de anidación.

### 4.1 Tenancy y miembros en varias ubicaciones

```
users/{uid}                 identidad, roles de plataforma, status
workspaces/{wid}            = Bodega. wid == uid del dueño
  status: active | suspended         solo super admin
  settings, theme, labels, featureOverrides
  /branches/{branchId}      = Punto. name, contact, status, defaultPaymentMode
  /members/{uid}            status, access: { [locationId]: role }, locationIds: [...]
domains/{hostname}          → { workspaceId, status }   solo super admin
usernames/{slug}            namespace único (sirve de `/cdr`)
storefronts/{wid}__{locationId}
appConfig/featureFlags
```

- **Un miembro puede estar en varias ubicaciones con un rol en cada una.** Ejemplo: la mamá de
  Charly es `ventas` en "Papás de Charly" y `ventas` en "Tía Charly"; el primo puede ser `admin` en
  su punto y `operaciones` en la bodega principal. Sí, a eso me refería con la D-6.
- `access` es un mapa ubicación → rol (lo usan las reglas: `memberAccess(wid)[locationId]`, una sola
  lectura). `locationIds` es el mismo dato en lista, para consultas y para el selector.
- **Ubicación activa**: igual que el selector de workspace de Runa, la UI trabaja sobre **una
  ubicación a la vez** (persistida en localStorage). Cambiar de "Papás" a "Tía" es un clic en el
  topbar. Cada consulta lleva `where('locationId', '==', activa)`, que es lo que las reglas pueden
  validar sin ambigüedad. La bodega principal con rol admin ve además las vistas globales.
- Invitado que quiere su propia bodega: nace `workspaces/{suUid}` y el selector de workspace decide
  dónde está parado (igual que Runa).

### 4.2 Catálogo e inventario

```
/suppliers/{id}          Steren, proveedor de cajas, técnico (type: vendor | repair)
/products/{id}           nombre, marca, modelo, categoría, barcodes[], supplierId, images[],
                         publicPrice, serialized
/productPricing/{id}     directPrice, avgCost            ← solo bodega principal
/units/{id}              solo productos serialized: serial/IMEI, condition, locationId,
                         purchaseOrderId, lineId, status
/unitCosts/{id}          costo asignado + reparaciones   ← solo bodega principal
/stock/{productId__condition__locationId}   cantidad agregada (la mantiene el servidor)
/stockMovements/{id}     libro inmutable: type, productId, unitIds?, qty, from, to, condition,
                         purchaseOrderId?, refType/refId, actor (uid + nombre congelado), at
```

- `condition`: `good` · `detail` · `repairable` · `in_repair` · `scrap` (merma) · `parts`.
- `locationId`: `main` · `{branchId}` · `repair:{supplierId}` · `sold` · `written_off`.
- **Serializado vs. cantidad (D-1, cerrado):** bandera `products.serialized`. Laptops, iPads, RAM y
  tarjetas madre con serie van por unidad; cables y mouse por cantidad.
- `stock` es caché; la verdad es `stockMovements`. Si diverge, se recalcula.

### 4.3 Órdenes de compra (antes "lotes")

Una orden de compra es **una compra**, sea de una sola laptop o de una caja grande con de todo.
La orden tiene proveedor, fecha, total pagado, fotos y notas, y **líneas** de dos tipos:

| Tipo de línea           | Ejemplo                                         | Costo                    | Contenido                            |
| ----------------------- | ----------------------------------------------- | ------------------------ | ------------------------------------ |
| `item`                  | 1 laptop a $4 500; 10 iPads a $2 000 c/u; 3 RAM | Conocido por pieza       | Se sabe al comprar                   |
| `bundle` (caja surtida) | Caja Steren de garantías, $3 000                | Solo el total de la caja | Se descubre al **recibir** (escaneo) |

- Una orden puede mezclar ambas (una caja surtida **y** dos laptops sueltas del mismo proveedor).
- **Recepción**: cada línea se recibe escaneando. En una `item` el producto ya está fijado y solo
  se elige condición. En una `bundle` cada escaneo agrega una pieza nueva a esa caja.
- **Prorrateo (D-2):** **solo aplica a `bundle`**. Al cerrar la recepción de la caja, su total se
  reparte entre sus piezas en proporción al `publicPrice`; la merma (`scrap`) va a $0 y su costo lo
  absorben las piezas vendibles. Una línea `item` no se prorratea: cada pieza lleva su costo real.
  Si una pieza de la caja no tiene `publicPrice`, avisa y no bloquea (se prorratea con el promedio
  de la caja hasta que se capture).
- Recibir una pieza de una caja ya prorrateada (te diste cuenta después de un cable más) reabre el
  prorrateo de esa caja; las piezas ya vendidas conservan su costo congelado.
- `avgCost` (WAC de Runa) se recalcula por producto con cada recepción.

**Rentabilidad (req. 12)**, en tres niveles:

1. **Por orden de compra** — "¿esta compra me dejó?": ingresos atribuidos (lo que pagaron los
   puntos + ventas directas + venta de merma) − total pagado − reparaciones.
2. **Por caja surtida** — mismo cálculo acotado a una línea `bundle`.
3. **Por producto** — margen real contra `avgCost`; contesta "¿le tengo que subir?".

Las tres con estado abierto mientras quede stock, y una **proyección** con el `directPrice` de lo que
queda.

### 4.4 Los cuatro precios

| Precio                   | Dónde vive                        | Quién lo pone     | Quién lo ve                  |
| ------------------------ | --------------------------------- | ----------------- | ---------------------------- |
| Precio público (mercado) | `products.publicPrice`            | Bodega            | Todos, y la tienda (tachado) |
| Precio venta directa     | `productPricing.directPrice`      | Bodega            | Solo bodega principal        |
| Precio a punto           | línea de la asignación, congelado | Bodega al asignar | Bodega + ese punto           |
| Precio final del punto   | línea de la venta                 | Punto al vender   | Punto + bodega               |

### 4.5 Asignaciones a puntos

```
/transfers/{id}   toLocationId, lines[{productId, unitIds?, condition, qty, branchPrice}],
                  paymentMode: prepaid | consignment | credit, status: draft → sent → received,
                  folio, snapshot
```

- Masiva o una por una, en el mismo diálogo: tabla editable con precio sugerido por punto y
  "aplicar a todos".
- La merma también se asigna, con su condición y su precio.
- Devolución punto → bodega = asignación inversa. Traspaso entre puntos: fuera de V1 (pasa por la
  bodega) **[decisión menor; avísame si lo quieres]**.
- `paymentMode` decide cuándo nace el cargo en la cuenta del punto (§4.7).

### 4.6 Ventas, cotizaciones y venta desde ticket

**Sí están contempladas las tres formas**, y todas terminan en el mismo documento `sales`:

```
/sales/{id}       locationId, lines[{productId, unitIds?, qty, unitPriceCents, refPriceCents,
                  condition}], origin: quick | normal | quotation | ticket, originId?,
                  customerId?, soldBy, soldByName, paidCents, method
/quotations/{id}  locationId, customer, lines, snapshot (inmutable al emitir),
                  status: draft → sent → approved | rejected, payments[], validUntil
/customers/{id}   directorio por bodega (lo trae Runa)
```

1. **Venta rápida**: cajón de Runa. Mostrador, cliente opcional.
2. **Venta normal**: formulario completo con cliente, varias líneas, pago parcial.
3. **Cotización grande**: el flujo presupuesto → cotización de Runa sin el costeo 3D. Se arma con
   líneas del catálogo (o líneas libres), se emite con snapshot inmutable y PDF, se manda por
   WhatsApp (enlace `wa.me`, sin correo), y al **aprobarse** se convierte en venta. Estados
   terminales bloqueados en reglas, igual que la FIX-2120. Al aprobar, **avisa y no bloquea** si el
   stock de la ubicación no alcanza (patrón Fase 75). Pagos parciales con "por cobrar" (FIX-2308).
4. **Venta desde ticket de la tienda**: el cliente levanta el ticket en la tienda de una ubicación
   (§7); el equipo lo atiende en el kanban; al marcarlo **entregado**, el diálogo ofrece registrar la
   venta con las líneas del ticket ya cargadas. Se mantiene la regla de Runa 60.22: **el ticket
   sugiere la venta, no la genera** (puede entregarse algo que se cobró distinto).

Toda venta genera movimiento `sell` y, si el punto está en consignación, el cargo a su cuenta.
Avisa y no bloquea si se vende por debajo del precio a punto o del costo.

### 4.7 Cuenta corriente del punto

```
/branchLedger/{id}   branchId, type: charge | payment | adjustment, amountCents, refType/refId,
                     at, actor, note       ← inmutable; corrección = asiento de ajuste
```

- `credit`: cargo al asignar. `consignment`: cargo al vender. `prepaid`: cargo + pago juntos.
- Saldo = Σ cargos − Σ pagos.

### 4.8 Reparaciones y solicitudes

```
/repairs/{id}          unitId | productId, supplierId (técnico), costCents, status: sent → back,
                       resultCondition
/branchRequests/{id}   branchId, type: restock | ask, productId? | texto, qty,
                       status: open → answered → fulfilled | declined, transferId?
```

El punto ve la disponibilidad de la bodega principal **con cantidades y sin precios** (D-5).

### 4.9 Escritura: cliente vs. servidor

Todo lo que mueve inventario o dinero (recibir, asignar, vender, devolver, reclasificar, aprobar
cotización, asentar pagos, prorratear) va por **rutas `/api/*` con Admin SDK y transacción**.
`stock`, `stockMovements`, `branchLedger`, `unitCosts` y `sales` quedan `allow write: if false`.
Catálogo, proveedores, clientes, solicitudes, borradores de cotización y configuración siguen por
cliente como en Runa. Con la D-4 cerrada (requiere conexión) no hay costo extra: no hace falta cola
offline.

---

## 5. Reportes

| Reporte                                   | Para              | Contenido                                          |
| ----------------------------------------- | ----------------- | -------------------------------------------------- |
| Estado de cuenta por punto                | Bodega y el punto | Asignado, vendido, devuelto, cargos, pagos, saldo  |
| Quién me debe                             | Bodega            | Ranking de saldos y antigüedad                     |
| Ganancia del punto                        | Punto y bodega    | Σ (precio final − precio a punto)                  |
| Ganancia de la bodega                     | Bodega            | Ingresos − costo − reparaciones                    |
| Rentabilidad por compra / caja / producto | Bodega            | §4.3 con proyección                                |
| Inventario por ubicación y condición      | Bodega            | Producto × ubicación × condición                   |
| Merma por proveedor                       | Bodega            | % de merma por proveedor y por caja                |
| Ventas por vendedor y por ubicación       | Bodega / punto    | `soldBy`; útil con la mamá de Charly en dos puntos |
| Cotizaciones por cobrar                   | Bodega / punto    | Patrón FIX-2308                                    |

Export CSV con `exportToCsv`.

---

## 6. Dominios propios por bodega

Sin cambios respecto a la V0:

1. App Hosting admite varios dominios en el mismo backend **[VERIFICAR tope y comodín]**.
2. `domains/{hostname}` → bodega, solo lo escribe el super admin.
3. `proxy.ts` (existe en Next 16.4.6: `node_modules/next/dist/docs/01-app/01-getting-started/16-proxy.md`)
   lee el `Host` y reescribe `/` → `/b/[slug]` y `/login` → `/b/[slug]/login`. Lectura por Admin SDK
   desde un punto de entrada `server` (lección de la FIX-2018).
4. Login acotado: tras autenticar, se lee `members/{uid}`; sin membresía activa → `signOut` + "Esta
   cuenta no pertenece a CDR". En tu dominio `/login` entra cualquiera.
5. Tres altas manuales por dominio, al runbook: App Hosting, Auth → Authorized domains, clave de
   reCAPTCHA de App Check.

Notas: no es frontera de seguridad; la sesión es por origen; Google solo por popup; el slug `/cdr`
sirve a quien no tiene dominio propio.

---

## 7. Tienda y tickets por ubicación

- `storefronts/{wid}__{locationId}` público. La bodega principal y cada punto tienen la suya.
- Catálogo público: `publicListings/{wid}__{locationId}__{productId}` (cantidad disponible, foto,
  precio de vitrina que pone la ubicación, precio público tachado; nunca costos ni precio a punto).
  Lo mantiene el servidor al mover stock.
- Ticket = `orders` de Runa (create anónimo validado en reglas, kanban, estados terminales en reglas)
  - `locationId`. Lo atiende esa ubicación; la bodega principal ve todos.
- Del ticket se puede **convertir a cotización** (si el cliente pide algo grande) o **registrar venta
  al entregar** (§4.6).
- Cada ubicación decide si publica su inventario o no (`storefront.isOpen` + publicar por producto).
- URLs: `runastock.app/cdr`, `runastock.app/cdr/p/papas-charly`, o el dominio propio
  **[VERIFICAR dominio disponible]**.

---

## 8. Theming por bodega

`theme: { primary, secondary, accent, logoUrl, colorScheme }` en el workspace y en el storefront;
variables CSS que alimentan los tokens existentes; contraste WCAG que avisa y no bloquea; logo en
`workspaces/{wid}/branding/`. Los puntos heredan el tema de la bodega.

---

## 9. Super admin, suspensión y roles

### 9.1 Super admin (solo tú)

- `users/{uid}.roles: ['admin']`, sembrado con `INITIAL_ADMIN_EMAIL`. Panel `/admin`: usuarios,
  bodegas, puntos, dominios, feature flags.
- **Para qué es la suspensión aquí:** no hay suscripción; Charly y Héctor te pagan por fuera. Si
  alguien abre una bodega sin tu permiso, la suspendes y **cae con todo lo que cuelga de ella**:
  sus puntos, sus empleados (dentro de esa bodega) y su tienda pública. El empleado conserva su
  cuenta y su acceso a otras bodegas donde también trabaje.
- En reglas: cada helper de acceso exige `isWorkspaceActive(wid)` (y `isBranchActive` para
  ubicaciones de punto). Para no sumar lecturas, el servidor denormaliza el estado en cada
  `members/{uid}` al suspender; las rutas `/api` lo verifican con `verifyRequestUser`. La tienda
  pública lee `storefronts.status`.
- Suspender es reversible y **no borra nada** (archivar en vez de borrar).
- Feature flags: global + `featureOverrides` por bodega.

**D-9 (cerrada):** una bodega recién creada nace **`pending`** hasta que tú la apruebes: como el
sistema no es abierto al público, es más simple aprobar a Charly y Héctor que perseguir a desconocidos. Quien
se registra sin bodega aprobada solo ve "Tu bodega está en revisión"; los invitados a una bodega
activa entran normal. Se controla con un flag global `requireWorkspaceApproval` para apagarlo el
día que quieras abrirlo.

### 9.2 Roles por ubicación

El rol se asigna **por ubicación** (§4.1). Bodega principal y punto usan los mismos tres roles
(admin, ventas, operaciones) con permisos distintos según el tipo de ubicación:

| Módulo                     | Bodega admin  | Bodega ventas  | Bodega ops              | Punto admin   | Punto ventas | Punto ops   |
| -------------------------- | ------------- | -------------- | ----------------------- | ------------- | ------------ | ----------- |
| Inventario global          | W             | R (sin costos) | W (recibir, clasificar) | —             | —            | —           |
| Órdenes de compra y costos | W             | —              | R (recibir, sin costos) | —             | —            | —           |
| Asignar a puntos           | W             | W              | R                       | —             | —            | —           |
| Inventario de su ubicación | W             | R              | R                       | W             | R            | W (recibir) |
| Venta rápida / normal      | W             | W              | —                       | W             | W            | —           |
| Cotizaciones               | W             | W              | —                       | W             | W            | —           |
| Tickets de su tienda       | W             | W              | R                       | W             | W            | R           |
| Cuenta corriente           | W             | R              | —                       | R (la suya)   | —            | —           |
| Pagos (abonos)             | W             | —              | —                       | —             | —            | —           |
| Reportes                   | W             | R parcial      | —                       | R (los suyos) | —            | —           |
| Solicitudes                | W (responder) | W              | R                       | W (pedir)     | W (pedir)    | W (pedir)   |
| Equipo                     | W             | —              | —                       | W (su punto)  | —            | —           |
| Ajustes, tema, tienda      | W             | —              | —                       | W (su tienda) | —            | —           |

Una sola fuente (`permissions.ts`); la seguridad real en reglas con `memberAccess(wid)[locationId]`.

---

## 10. Escaneo de códigos (D-3, cerrado)

- **Por defecto, pistola** USB/Bluetooth (se comporta como teclado). Campo con foco permanente en
  las pantallas de recepción y venta.
- **Botón "Usar cámara"** que abre el escáner por cámara. Autorizaste agregar la librería; en la
  Fase 4 se propone el paquete exacto y la versión antes de instalar. Candidata: `@zxing/browser`
  (Code128, EAN-13, UPC, QR; funciona en Safari iOS). Se intenta primero `BarcodeDetector` nativo
  donde exista y la librería es el respaldo, cargada con `import()` dinámico para no inflar el
  bundle de quien usa pistola.
- La preferencia (pistola o cámara) se recuerda por dispositivo.
- Requiere HTTPS (la PWA ya lo tiene) y permiso de cámara; si se niega, avisa y regresa a pistola.
- Etiquetas internas para piezas sin código: fase posterior.

---

## 11. Imágenes, auth, App Check

- Storage: `workspaces/{wid}/products/{productId}/*`, `purchaseOrders/{id}/*` (fotos de la caja),
  `branding/*`. Compresión en cliente con canvas; tope por archivo en reglas.
- Auth: correo + contraseña y Google por popup; reset con el correo nativo de Firebase Auth.
- App Check: reCAPTCHA Enterprise (v3 ya no se acepta, 1.0.4), monitor → enforce; cada dominio de cliente en la clave.
- **Requiere conexión** (D-4): sin persistencia offline de escrituras. Se mantiene la PWA instalable
  y la caché de lectura de Firestore; un aviso claro de "sin conexión" deshabilita los botones de
  venta y recepción.

---

## 12. Plan por fases

Validación de cada fase: build + lint + format + test (+ test:rules si tocan reglas), en tu máquina.

| #   | Fase                          | Contenido                                                                                                                       | Depende |
| --- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ------- |
| 0   | Arranque del repo             | Ver §12.1                                                                                                                       | —       |
| 1   | Identidad y super admin       | Alta, workspaces, selector, legal gate, `/admin`, suspensión en reglas, aprobación de bodegas (D-9)                             | 0       |
| 2   | Puntos, ubicaciones y equipo  | `branches`, miembros multi-ubicación, ubicación activa, invitaciones, matriz §9.2 en reglas + `test:rules`                      | 1       |
| 3   | Catálogo                      | Proveedores, productos, barcodes, imágenes, `productPricing` separado, clientes                                                 | 2       |
| 4   | Órdenes de compra y recepción | Líneas `item`/`bundle`, recepción con pistola y cámara, condiciones, prorrateo, WAC, `stockMovements`, rutas `/api/inventory/*` | 3       |
| 5   | Inventario global             | Ubicación × condición, reclasificar, reparaciones, merma                                                                        | 4       |
| 6   | Asignaciones                  | Masiva, precios a punto, modos de pago, devolución, remisión PDF                                                                | 5       |
| 7   | Ventas                        | Rápida y normal en bodega y punto                                                                                               | 6       |
| 8   | Cotizaciones                  | Presupuesto → cotización inmutable, PDF, WhatsApp, pagos, aprobar → venta                                                       | 7       |
| 9   | Cuenta corriente y reportes   | `branchLedger`, abonos, estados de cuenta, reportes §5, CSV                                                                     | 7       |
| 10  | Rentabilidad                  | Por compra, por caja y por producto, con proyección                                                                             | 9       |
| 11  | Solicitudes de punto          | `branchRequests`, disponibilidad sin precio, convertir a asignación                                                             | 6       |
| 12  | Tiendas y tickets             | Storefront por ubicación, `publicListings`, kanban, ticket → venta / cotización                                                 | 8       |
| 13  | Theming por bodega            | Colores, logo, contraste                                                                                                        | 1       |
| 14  | Dominios propios              | `domains`, `proxy.ts`, login acotado, runbook                                                                                   | 13      |
| 15  | Flags por bodega              | `featureOverrides` + panel                                                                                                      | 1       |
| 16  | Cierre V1                     | Seed demo (bodega ficticia), e2e, guía, landing, tag `v1.0.0`                                                                   | todo    |

Orden recomendado para que Charly lo use pronto: 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 9, luego 8, 12,
13, 14 y el resto.

### 12.1 Fase 0 contra el estado real del repo

Lo que vi en `runa-stock` hoy y lo que la Fase 0 tiene que resolver:

- [ ] `app/` está en la raíz y `tsconfig` mapea `@/*` → `./*`. Mudar a `src/app` y `@/*` → `./src/*`
      (FSD de Runa).
- [ ] `.gitignore` ignora `.env*`, **incluido `.env.example`**. Agregar `!.env.example`, porque la
      convención es que toda variable nueva va en el mismo commit a ese archivo.
- [ ] Next 16.4.6 / React 19.3.0 (Runa usa 16.3.1 / 19.2.8). Antes de copiar layouts, `proxy`,
      rutas `/api` o config, leer las guías de `node_modules/next/dist/docs/` como pide el
      `AGENTS.md` del repo.
- [ ] Mantener el bloque `nextjs-agent-rules` de `AGENTS.md` (lo regenera `next dev`) y escribir
      `CLAUDE.md`, `ARCHITECTURE.md`, `PRD.md`, `DESIGN_SYSTEM.md` nuevos, al día desde el inicio.
- [ ] **Dependencias del core a instalar, para tu autorización explícita** (son las de Runa, sin
      las que dependen de servicios fuera de alcance): `firebase`, `firebase-admin`, `server-only`,
      `zod`, `react-hook-form`, `@hookform/resolvers`, `@tanstack/react-query`, `zustand`,
      `radix-ui`, `shadcn`, `class-variance-authority`, `clsx`, `tailwind-merge`, `tw-animate-css`,
      `lucide-react`, `framer-motion`, `sonner`, `vaul`, `next-themes`, `@react-pdf/renderer`,
      `@dnd-kit/*`; dev: `prettier`, `eslint-config-prettier`, `vitest`, `@vitejs/plugin-react`,
      `jsdom`, `@testing-library/*`, `@firebase/rules-unit-testing`, `firebase-tools`,
      `@playwright/test`, `tsx`. Las versiones se fijan al instalar.
- [ ] Copia **por lista blanca** desde Runa: `shared/ui` (componentes shadcn que se usen),
      `shared/lib` (`utils`, `money`, `format`, `logger` sin Sentry, `verifyRequestUser`,
      `exportToCsv`, `slugify`, `phone`, `whatsapp`, `color-scheme*`, `app-version`),
      `shared/api` (`firebase`, `firebase-admin`, `firestore` factory, `storage`,
      `assert-feature-enabled`), `scripts/check-lint-ceiling.mjs` (techo 0) y
      `check-color-literals.mjs`, `.prettierrc.json`, configs de Vitest y Playwright,
      `.claude/commands/{phase,fix,auto-phases}.md` adaptados, `TEMPLATE-PHASE.md`.
- [ ] Proyecto nuevo de Firebase/GCP, `firebase.json` + `apphosting.yaml` sin variables de Stripe.

---

## 13. Decisiones

| #    | Decisión                                       | Estado                                                                                                                                                                                                                            |
| ---- | ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D-0  | Nombre                                         | **Cerrada:** Runa Stock · Bodega · Punto                                                                                                                                                                                          |
| D-1  | Serializado vs. cantidad                       | **Cerrada:** bandera `serialized`                                                                                                                                                                                                 |
| D-2  | Prorrateo                                      | **Cerrada:** proporcional al precio público, solo dentro de cajas surtidas; merma a $0                                                                                                                                            |
| D-3  | Escaneo                                        | **Cerrada:** pistola por defecto + botón de cámara con librería autorizada                                                                                                                                                        |
| D-4  | Offline                                        | **Cerrada:** requiere conexión                                                                                                                                                                                                    |
| D-5  | Disponibilidad visible al punto                | **Cerrada:** cantidades sin precios                                                                                                                                                                                               |
| D-6  | Miembro en varias ubicaciones                  | **Cerrada:** sí, rol por ubicación + ubicación activa                                                                                                                                                                             |
| D-7  | Dinero                                         | **Cerrada:** centavos enteros en ventas, cotizaciones y cuenta corriente                                                                                                                                                          |
| D-8  | Repo                                           | **Cerrada:** repo nuevo, copia por lista blanca                                                                                                                                                                                   |
| D-9  | Bodega nueva: activa o pendiente de aprobación | **Cerrada:** nace `pending`; flag global `requireWorkspaceApproval`                                                                                                                                                               |
| D-10 | Dependencias de la Fase 0 (§12.1)              | **Cerrada:** autorizadas el 28-nov-2026. Escaneo: `@zxing/browser` 0.2.1 + `@zxing/library` 0.23.0, autorizadas el 29-nov-2026 (Fase 4). QR de cobro: `qrcode` 1.5.4 + `@types/qrcode` 1.5.6, autorizadas el 3-dic-2026 (Fase 21) |

---

## 13.1 Flujo de ramas y release (decidido 28-nov-2026)

- **`develop`**: rama de trabajo. Cada fase entra aquí con su commit semántico
  (`feat(fase-N): …`). No se hace bump ni deploy por fase.
- **`main`**: solo recibe lo que va a Firebase App Hosting. Se toca únicamente para un release.
- **Release**, cuando algo está estable y probado en local:
  1. Elias valida en su máquina: build, lint, format, test, test:rules y e2e.
  2. `npm version <patch|minor|major>` en `develop` (sube `package.json`; `APP_VERSION` sale de ahí).
  3. PR `develop` → `main`, merge.
  4. Tag `vX.Y.Z` sobre el merge.
  5. Deploy a App Hosting desde `main` (y `firebase deploy --only firestore,storage` si cambiaron
     reglas o índices). Lo hace Elias.
- Fixes urgentes de producción: rama `fix/*` desde `main`, PR a `main` con patch, y merge de vuelta a
  `develop`.
- Esto se escribe en `CLAUDE.md` en la Fase 0.

---

## 14. Riesgos

- **Lecturas en reglas**: alcance + suspensión deben resolverse con una sola lectura del miembro.
  Probar en `test:rules`.
- **Consistencia de stock**: escritura solo por `/api` transaccional.
- **Prorrateo reabierto**: recibir tarde una pieza de una caja mueve el costo de las piezas no
  vendidas; tiene que quedar en el libro como movimiento de ajuste, no como edición silenciosa.
- **Altas manuales por dominio**: runbook obligatorio; App Check en enforce tumba el dominio si
  falta la clave.
- **Privacidad entre puntos**: toda consulta lleva filtro de ubicación; espejo cliente de la regla
  (patrón FIX-2512).
- **Legal**: aviso de privacidad nuevo (clientes finales, proveedores), con [CONFIRMAR].
