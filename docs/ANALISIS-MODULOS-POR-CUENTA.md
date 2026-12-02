# Módulos por cuenta: apagar secciones a un usuario desde Super admin

> **Estado (2-dic-2026):** implementado como la Fase 19
> (`docs/phases/PHASE-19-MODULOS-POR-CUENTA.md`), con D-19.1 a D-19.4 como se recomiendan abajo.
> Diferencias con este análisis: `guardInventory` conserva su parámetro `flag` (algunas rutas
> usan banderas que no son de módulo, como `enablePaymentDetails`) y suma `module` obligatorio; en
> reglas, las lecturas que se cierran son sólo `tickets` y `branchRequests` (cotizaciones, órdenes
> y reparaciones las leen también Tickets, Inventario y Reportes).

## Qué pide Elias

1. **Su cuenta de super admin sólo ve Super admin.** No usa Runa Stock como cliente; lo que prueba
   lo prueba con la cuenta de `seed-presentacion`. Su menú no debería tener Inicio, Ventas,
   Catálogo…
2. **Apagar un módulo a una cuenta concreta.** Para soporte ("a Charly le truena Cotizaciones,
   apágaselo mientras lo arreglo") o mantenimiento (un issue que no quiero que nadie más dispare).
3. **Que se oculte del menú Y se bloquee el acceso.** En Runa Forge el bloqueo funcionaba pero el
   menú seguía mostrando el módulo (FIX-2029). No repetirlo.

## Cómo lo hace Runa Forge (develop 2.20.0 + FIX-2029, `c355be0` y `e4f7149`)

**Datos.** Tres capas, en este orden de precedencia:

| Capa                    | Dónde vive                                         | Quién la escribe                                           |
| ----------------------- | -------------------------------------------------- | ---------------------------------------------------------- |
| Apagón global de módulo | `appConfig/moduleAccess` (`{modulo: boolean}`)     | Admin, desde el cliente                                    |
| Módulos de la cuenta    | `users/{uid}.allowedModules` (lista **permitida**) | Admin, `UserPermissionsDialog` → `setDoc` desde el cliente |
| Rol de equipo           | matriz `canAccessModule(workspaceRole, module)`    | código                                                     |

Aparte están las feature flags de la Fase 31 (`appConfig/featureFlags`: Stripe, CFDI, CRM…), que
no son por módulo.

**Decisión única (FIX-2029).** `resolveModuleBlock()` en `entities/module-access` devuelve el
**motivo** (`platform` | `account` | `role` | `null`) y `isModuleVisible()` es el mismo cálculo
como booleano. `ModuleGuard` (cartel al entrar), `NavList` (barra lateral y hamburguesa) y
`BottomNav` consumen la misma función. El bug era que el guard encadenaba las tres capas y el menú
sólo miraba el rol: **la regla estaba escrita dos veces y ya había divergido**.

**Segunda pasada (`e4f7149`).** El aterrizaje (`dashboard` fijo en 4 sitios) pasó a
`resolveLandingSegment()`: el primer módulo visible y, si no queda ninguno, `/admin`. Sin eso, una
cuenta de sólo-admin entraba a leer "el Dashboard está apagado".

**Lo que Runa Forge NO hace (y no hay que copiar):**

- **Todo es de UI.** `firestore.rules` no menciona `allowedModules` ni `moduleAccess`, y ninguna
  ruta `/api` los revisa. Escribir la URL o llamar al SDK salta el bloqueo.
- **El propio usuario puede desbloquearse.** La regla de `users/{userId}` deja al dueño cambiar
  cualquier campo salvo `trialEndsAt`, `usernameChangeCount`, `usernameChangedAt` y `username`:
  `allowedModules` no está en la lista. Con la consola del navegador una cuenta se devuelve sus
  módulos. Vale un FIX en Runa Forge aparte.
- **Lista permitida en vez de lista bloqueada.** Cada módulo nuevo hay que agregarlo a las cuentas
  existentes (migración) o nace apagado para todos.

## Lo que ya tiene Runa Stock

- **Banderas globales y por bodega (Fase 15):** `appConfig/featureFlags` +
  `workspaces/{wid}.featureOverrides`, resueltas por `resolveFeatureFlags()` (cliente, servidor y
  tienda). **D-15.4:** la bodega sólo apaga y el apagado global gana. Cubren 8 banderas
  (`enableSales`, `enableQuotations`, `enableStorefronts`…), **no** los 20 módulos: Catálogo,
  Inventario, Clientes, Proveedores, Equipo, Reportes, Inicio y Ajustes no tienen bandera.
- **Matriz de rol por ubicación:** `MODULE_PERMISSIONS` en `entities/team` (20 `AppModule` ×
  principal/punto × admin/ventas/operaciones).
- **Menú:** `useNavItems()` (`widgets/app-layout`) filtra por `platformAdminOnly`, `flag`,
  `mainOnly/branchOnly` y `canSeeModule`. La relación módulo → bandera vive en `NAV_ITEMS`.
- **Guard de pantalla:** `ModuleGuard` (`widgets/app-layout`) **sólo mira el rol**.
- **Servidor:** `authorizeRequest()` ya lee `users/{uid}` en cada `/api`;
  `guardInventory()` (38 llamadas) y otras 9 rutas pasan por `loadWorkspaceActor()` y resuelven la
  bandera con los overrides (404 si está apagada).
- **Reglas:** `isActiveUser()` ya hace `get(users/{uid})` en casi toda regla; `users/{uid}` sólo
  deja al dueño tocar `displayName` y la aceptación legal (un campo nuevo queda protegido solo).
- **Aterrizaje:** `/${slug}/inicio` fijo en `LoginForm` (2), `LoginSessionGate` y
  `VerifyInviteScreen`.

### El mismo bug de Runa Forge, pero al revés, ya existe aquí

El menú sí esconde un módulo con su bandera apagada, pero **`ModuleGuard` no mira banderas**: con
`enableSales` apagado en una bodega, escribir `/{slug}/ventas` abre la pantalla. Lo de escritura
sí lo para el servidor (404), así que no hay riesgo de datos, pero la pantalla se ve y falla al
guardar. Es la misma causa de fondo: la decisión está repartida entre `useNavItems` y
`ModuleGuard`. Este trabajo lo arregla de paso (fase 19.1).

## Diseño propuesto

### Una cuarta capa, sólo para apagar

Precedencia, de la que más manda a la que menos (todas sólo **apagan**, como D-15.4):

1. **Global** (`appConfig/featureFlags`): incidente de plataforma.
2. **Bodega** (`featureOverrides`): esa bodega no tiene el módulo.
3. **Cuenta** (nuevo, `users/{uid}.blockedModules`): esa persona no lo ve, en ninguna bodega.
4. **Rol en la ubicación** (`MODULE_PERMISSIONS`): lo que su puesto le deja ver.

### Datos

```ts
// users/{uid}
blockedModules?: AppModule[];          // lista BLOQUEADA: un módulo nuevo nace abierto
blockedModulesNote?: string | null;    // motivo opcional, lo ve la cuenta ("Mantenimiento: …")
blockedModulesUpdatedAt?: number;
blockedModulesUpdatedBy?: string;      // uid del super admin
```

- **En el usuario, no en el miembro.** El dueño de una bodega no tiene documento en `members`, y
  el caso es "esta persona" (soporte), no "esta persona en esta bodega". Además `users/{uid}` ya se
  lee en reglas, en servidor y en cliente: **cero lecturas nuevas** en los tres lados.
- **Lista bloqueada, no permitida.** Lo contrario de Runa Forge a propósito: sin migraciones y un
  módulo nuevo no desaparece en silencio.
- **Lo escribe sólo el servidor:** `POST /api/admin/users/{uid}/modules` (Admin SDK,
  `requirePlatformAdmin`), igual que `featureOverrides`. La regla de `users/{uid}` ya impide que el
  dueño lo toque (prueba en `tests/firestore-rules/identity.test.ts`).
- `Super admin` **no es un módulo**: no se puede bloquear, así Elias nunca se queda fuera.

### Una sola función para decidir (la lección de FIX-2029)

En `entities` (p. ej. `entities/module-access`, importa `team`, `feature-flags` y `user`):

```ts
export const MODULE_FLAG: Partial<Record<AppModule, FeatureFlagKey>> = {
  sales: "enableSales",
  quotations: "enableQuotations",
  tickets: "enableStorefronts",
  storefront: "enableStorefronts",
  purchaseOrders: "enablePurchaseOrders",
  assignments: "enableAssignments",
  requests: "enableBranchRequests",
  ledger: "enableBranchLedger",
};

export type ModuleBlockReason = "flag" | "account" | "role";

export function resolveModuleBlock(input: {
  module: AppModule;
  flags: FeatureFlags; // ya resueltas: global + bodega + piloto
  blockedModules: readonly AppModule[];
  locationId: LocationId | null;
  role: LocationRole | null;
}): ModuleBlockReason | null;

export const isModuleOpen = (input) => resolveModuleBlock(input) === null;
```

- La relación módulo → bandera **sale de `NAV_ITEMS`** y baja a `entities`, para que el menú, el
  guard y el servidor usen la misma tabla. `NavItem.flag` desaparece; el ítem sólo declara
  `module`.
- La consumen: `useNavItems` (barra lateral, hamburguesa y barra inferior), `ModuleGuard`,
  `useSettingsTabs` (pestañas de Ajustes), las tarjetas de Inicio (`workspace-home.tsx`, que hoy
  mira banderas a mano) y el servidor.
- Una prueba fija que cada `AppModule` tenga su ítem de menú o esté en una lista explícita de
  "sin menú" (`payments`, `repairs`…), como `ungroupedModules()` de Runa Forge.

### UI

- **Menú:** `useNavItems` espera a que carguen el perfil y las banderas antes de pintar. Hoy
  `useWorkspaceFeatureFlags` devuelve los defaults (todo encendido) mientras carga, así que un
  módulo apagado asoma en un parpadeo. Runa Forge lo corrigió en la misma FIX-2029.
- **Al entrar por URL:** `ModuleGuard` pinta el cartel según el motivo:
  - `flag`: "Módulo apagado" (como hoy en el servidor).
  - `account`: "Esta sección está en mantenimiento para tu cuenta" + `blockedModulesNote` si hay.
  - `role`: el cartel actual de "Sin acceso en esta ubicación".
- **Aterrizaje:** en vez de copiar `resolveLandingSegment` en 4 sitios, **`/inicio` decide**: si
  Inicio está cerrado para esa sesión, redirige al primer ítem visible del menú y, si no queda
  ninguno, a `/{slug}/admin` (super admin) o al cartel. Es un solo sitio y ahí ya se conocen la
  ubicación activa, el rol y las banderas, que el login todavía no tiene.
- **Super admin → Cuentas:** botón "Módulos" por cuenta, con los módulos agrupados como el menú
  (Ventas, Mercancía, Dinero…), interruptor "Abierto / Apagado", campo "Motivo (lo verá la
  cuenta)" y dos atajos: "Apagar todo" (deja sólo Super admin, caso 1) y "Abrir todo". Columna o
  insignia "N módulos apagados" en la tabla para no olvidar a nadie apagado.
- **Notificaciones push:** quien tiene Tickets apagado no recibe el aviso de ticket nuevo
  (`/api/push/notify` filtra por `blockedModules`).

### Servidor

- `authorizeRequest()` ya lee `users/{uid}`: agrega `blockedModules` a `RequestUser` (sin lectura
  extra) y de ahí a `WorkspaceActor`.
- `guardInventory(request, wid, roles, { module, flag })`: **`module` obligatorio** en el tipo, así
  TypeScript obliga a declararlo en las 38 llamadas y en las que vengan. La bandera se deduce de
  `MODULE_FLAG[module]` (se va el parámetro `flag`, salvo excepciones que hoy pasan `null`).
- Las 9 rutas que usan `loadWorkspaceActor` directo y `quotations/_lib/access.ts` llaman a un
  helper `assertModuleOpen(actor, module)`.
- Respuesta: bandera apagada sigue en **404** (D-15.4, como si no existiera); cuenta bloqueada
  responde **403** "Esta sección está en mantenimiento para tu cuenta".
- Se aplica también al super admin (para el caso 1 es lo coherente); como `Super admin` no es
  módulo, siempre puede abrirse sus módulos otra vez.

### Reglas de Firestore

Helper sin lecturas nuevas (`myUser()` ya se leyó en `isActiveUser()`, y Firestore cuenta una sola
vez el mismo documento por evaluación):

```
function moduleOpen(m) {
  return !(m in myUser().get('blockedModules', []));
}
```

Dónde se pone:

| Colección (escrituras de cliente)         | Módulo                    |
| ----------------------------------------- | ------------------------- |
| `products`, `productPricing`              | `catalog`                 |
| `locationPrices`                          | `locationInventory`       |
| `people` (según `roles`), `customerLinks` | `customers` / `suppliers` |
| `branches`                                | `branches`                |
| `pdfSettings`, `pdfConditions`            | `settings`                |
| `tickets` (update)                        | `tickets`                 |
| `branchRequests` (create/update)          | `requests`                |

| Colección (lecturas de un solo módulo) | Módulo           |
| -------------------------------------- | ---------------- |
| `quotations`                           | `quotations`     |
| `tickets`                              | `tickets`        |
| `purchaseOrders`, `purchaseOrderViews` | `purchaseOrders` |
| `repairs`, `repairViews`               | `repairs`        |
| `branchRequests`                       | `requests`       |

Todo lo que mueve inventario o dinero ya está en `allow write: if false` y lo cubre el servidor.

**Lo que NO se bloquea en lecturas, a propósito (decisión para Elias, D-19.3):** `sales`,
`branchLedger`, `stock`, `units`, `products`, `people`. Los leen varios módulos: Reportes lee
ventas y cuenta corriente, Ventas lee catálogo, existencias y clientes, Inicio lee de todo. Cerrar
`sales` a quien tiene Ventas apagado le rompe Reportes. El objetivo de esta capa es **que la cuenta
no dispare el módulo con problema**, no esconderle datos: qué datos ve una persona lo sigue
decidiendo su rol, que sí está en reglas. El super admin queda fuera de esta regla
(`isPlatformAdmin()` lo deja leer todo, lo necesita para la consola).

## Qué tan complicado es

**Medio, sin piezas nuevas.** Es el mismo patrón de la Fase 15, un nivel más abajo. No hay
dependencias nuevas, ni índices, ni variables de entorno, y no cuesta lecturas de Firestore extra.
Lo que lleva trabajo es la cantidad de sitios, no la dificultad:

- ~1 día de trabajo para 19.1 + 19.2 (resolutor, menú, guard, aterrizaje, panel y ruta de admin).
  Con eso el caso 1 de Elias ya funciona.
- ~1 día para 19.3 (servidor: 47 rutas, la mayoría por `guardInventory`) y 19.4 (reglas con sus
  pruebas). Con eso el bloqueo es real y no sólo visual.

Riesgos:

- **Módulos compartidos.** Ajustes agrupa `settings` y `storefront`; Directorio y Puntos comparten
  `branches`; Clientes y Proveedores comparten `people`. Apagar `branches` apaga los dos.
  Aceptable para soporte; si estorba, se separan módulos después.
- **Rutas que no son de módulo** (`/api/catalog/lookup` la usa Ventas y Recepción para escanear):
  se marcan con el módulo que las origina o se dejan libres. Se decide ruta por ruta en 19.3.
- **Apagar Inicio.** Hoy todo el mundo aterriza en `/inicio`; por eso el redirect de 19.1 va
  antes que el panel.

## Fases

### 19.1 · Una sola decisión (arregla además el bug actual de banderas)

- [ ] `entities/module-access`: `MODULE_FLAG`, `resolveModuleBlock`, `isModuleOpen` + pruebas de
      precedencia (bandera > cuenta > rol) y de cobertura de módulos.
- [ ] `useNavItems` usa el resolutor y espera a perfil y banderas; `NavItem.flag` desaparece.
- [ ] `ModuleGuard` usa el resolutor (arregla `/ventas` abierto con `enableSales` apagado).
- [ ] `SettingsTabs` e Inicio (`workspace-home`) usan el resolutor.
- [ ] `/inicio` redirige al primer módulo visible, o a `/admin` si no queda ninguno.

### 19.2 · Apagar por cuenta desde Super admin (caso 1 de Elias)

- [ ] `blockedModules`, `blockedModulesNote`, `…UpdatedAt/By` en el esquema de usuario.
- [ ] `POST /api/admin/users/{uid}/modules` + prueba en `tests/server-routes/` (sólo super admin,
      módulos válidos, sella quién y cuándo).
- [ ] Panel "Módulos" en Cuentas con grupos del menú, "Apagar todo / Abrir todo", motivo e
      insignia de módulos apagados en la tabla.
- [ ] Cartel de `ModuleGuard` con el motivo `account` y la nota.
- [ ] Prueba de reglas: el dueño no puede escribir `blockedModules` en su `users/{uid}`.

### 19.3 · Bloqueo en el servidor

- [ ] `blockedModules` en `RequestUser` y `WorkspaceActor`.
- [ ] `guardInventory` con `module` obligatorio; `assertModuleOpen` en las rutas directas y en
      `quotations/_lib/access.ts`.
- [ ] `/api/push/notify` no avisa de un módulo apagado a esa cuenta.
- [ ] Pruebas: 403 con módulo apagado a la cuenta, 404 con la bandera apagada, y que otra cuenta
      de la misma bodega sigue funcionando.

### 19.4 · Bloqueo en reglas

- [ ] `moduleOpen(m)` y las dos tablas de arriba en `firestore.rules`.
- [ ] Pruebas en `tests/firestore-rules/` por colección: cuenta bloqueada niega, otra cuenta
      permite, super admin lee.
- [ ] `ARCHITECTURE.md` §5 y `docs/PRUEBAS-MANUALES.md` (apagar Cotizaciones a la cuenta de
      `seed-presentacion`, revisar menú, URL directa y ruta; apagar todo a la cuenta de Elias).
- [ ] Deploy de reglas en el release (`firebase deploy --only firestore`).

Validación por fase: `build` + `lint` + `format:check` + `test` (+ `test:rules` en 19.2 y 19.4).

## Decisiones para Elias

- **D-19.1 · Por cuenta en todas sus bodegas** (recomendado) o por cuenta y bodega. Lo segundo
  obliga a guardar el bloqueo del dueño en otro lado (no tiene `members`) y le cuesta una lectura
  más a cada regla.
- **D-19.2 · La cuenta ve el motivo** (recomendado: "en mantenimiento para tu cuenta" + nota
  opcional) o un cartel genérico sin explicación.
- **D-19.3 · Reglas:** escrituras de cliente + lecturas de colecciones de un solo módulo
  (recomendado) o también lecturas compartidas, aceptando que apagar Ventas rompe Reportes a esa
  cuenta.
- **D-19.4 · ¿El dueño de una bodega puede apagar módulos a su gente?** Fuera de alcance por
  ahora: eso ya lo hace el rol por ubicación. Si se pide, reutiliza esta misma capa.

## Alternativa rápida sólo para el caso 1

Si lo único urgente fuera que la cuenta de Elias no vea el panel: `/admin` ya funciona solo, sin
menú de bodega, cuando la cuenta no tiene bodega propia (`AdminPage` sólo redirige a
`/{homeSlug}/admin` si existe). Pero la bodega de Elias usa el enlace reservado `runa-stock`, y la
capa por cuenta hace falta igual para el caso 2, así que no se recomienda.
