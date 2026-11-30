# Fase 2 · Puntos, ubicaciones y equipo

> Estado: cerrada (29-nov-2026) · Depende de: Fase 1 · Plan: §4.1, §9.2

## Por qué

Charly reparte mercancía a "Papás de Charly" y "Tía Charly", y la misma persona puede ayudar en
los dos. Esta fase crea los puntos y el acceso por ubicación sobre el que se apoya todo lo demás.

## Decisiones de la fase

- **D-2.1** Ubicación = `main` (bodega principal) o `{branchId}`. Todo dato operativo lleva
  `locationId`.
- **D-2.2** `members/{uid}.access: { [locationId]: 'admin' | 'ventas' | 'operaciones' }` +
  `locationIds[]` (mismo dato en lista). Las reglas usan `access`; las consultas y el selector usan
  `locationIds`.
- **D-2.3** La UI trabaja sobre **una ubicación activa** a la vez (topbar, persistida por bodega en
  localStorage). Toda consulta lleva `where('locationId','==',activa)`.
- **D-2.4** Invitar: dueño y admin de `main` invitan a cualquier ubicación; admin de un punto invita
  solo a su punto y con roles de su punto. Lo media `/api/workspace/members` (reglas no alcanzan).
- **D-2.5** Invitaciones sin correo (Runa): `pending` con email, aceptación tras `ensureUserProfile`,
  caducan a 7 días. El enlace se comparte por WhatsApp.
- **D-2.6** Punto suspendido: `branches/{id}.status`, denormalizado en `members.branchStatus` por
  ubicación (lo escribe el servidor).

## Tareas atómicas

### 1. Datos y reglas

- [x] `branches/{id}`: name, contactName, phone, status (`active | suspended | archived`),
      defaultPaymentMode, createdAt.
- [x] `members/{uid}`: status, email, displayName, access, locationIds, workspaceStatus,
      suspendedLocations[], invitedBy, invitedAt, expiresAt.
- [x] Helpers: `member(wid)` (una lectura), `roleAt(wid, loc)`, `isMainAdmin(wid)`,
      `canAccessLocation(wid, loc)` (miembro activo + bodega activa + ubicación no suspendida).
- [x] `branches`: lectura para miembros de la bodega; escritura solo dueño/admin `main`.
- [x] `members`: lectura de sí mismo; dueño/admin `main` leen todos; admin de punto lee los de su
      punto. Escritura solo vía `/api` (`allow write: if false`).
- [x] `test:rules`: un miembro de "Tía" no lee datos de "Papás"; la mamá con acceso a ambas lee las
      dos; punto suspendido corta solo ese punto.

### 2. Servidor

- [x] `POST/PATCH/DELETE /api/workspace/members` (invitar, cambiar acceso, quitar) con D-2.4 y la
      guarda de "no dejar la bodega sin admin `main`".
- [x] `POST /api/workspace/accept-invite` (de Runa, con `access`).
- [x] `POST /api/workspace/branches/{id}/status` (dueño/admin `main` y super admin).
- [x] `tests/server-routes/`: admin de punto no puede invitar a `main` ni a otro punto; cross-tenant.

### 3. Entidades y features

- [x] `entities/branch`, `entities/member` (esquema + api + hooks).
- [x] `entities/location`: `useActiveLocation()`, `useMyLocations()`, tipo `LocationId`.
- [x] `entities/team/model/permissions.ts`: matriz §9.2 del plan (módulo × tipo de ubicación × rol) + `SECTION_PERMISSIONS`; espejo cliente de `canAccessLocation`.
- [x] `features/team`: invitar, editar acceso por ubicación, quitar.

### 4. UI

- [x] Pantalla Puntos: lista, alta, editar, suspender/archivar (confirmación).
- [x] Pantalla Equipo: miembros con chips de ubicación→rol; invitar con selección de ubicaciones.
- [x] Selector de ubicación en topbar; sidebar filtrado por `permissions.ts`.
- [x] `ModuleGuard` por módulo y ubicación activa.

### 5. Cierre

- [x] build · lint · format · test · test:rules.
- [x] Commit `feat(fase-2): puntos, miembros multi-ubicación y equipo`.

## Notas de ejecución (29-nov-2026)

- **Invitaciones en `invites/{wid}__{email}` (raíz), no dentro de `members`.** Aceptar busca por
  correo entre todas las bodegas; en raíz basta el índice automático de un campo (una consulta
  `collectionGroup` exige un índice que habría que desplegar aparte). `members/{uid}` queda sólo
  para miembros activos, con id = uid, y la regla lo lee con un solo `get`.
- **Aceptar exige correo verificado.** Sin eso, alguien podría registrarse con correo y contraseña
  usando el correo de otra persona y quedarse con su lugar. Google llega verificado.
- **Quien llega invitado no crea bodega propia.** `ensureAccount` acepta invitaciones antes de crear
  `workspaces/{uid}` y la omite si ya pertenece a alguna bodega (§4.1: "invitado que quiere su
  propia bodega" se resuelve después). Así la lista "En revisión" del super admin no se llena de
  bodegas vacías de empleados.
- **El dueño no tiene documento en `members`**: es admin en todas sus ubicaciones (`roleAt`). La
  guarda "no dejar la bodega sin admin de la principal" se cumple por construcción; además nadie
  puede cambiar ni quitar su propio acceso.
- **Admin de punto** (D-2.4): invita, edita y quita sólo en sus puntos; al editar o quitar, el
  servidor conserva el acceso de esa persona en las demás ubicaciones. La lista de equipo la sirve
  `GET /api/workspace/members` ya filtrada a sus ubicaciones (las reglas no pueden filtrar un
  listado por la intersección de dos arreglos).
- **Estado de un punto** por `/api` (copia el corte a `members.suspendedLocations`); los datos
  del punto (nombre, contacto, modo de pago) por cliente con regla.
- `users/{uid}.memberships` ahora guarda `workspaceName` y `workspaceUsername` para el selector de
  bodega y el aterrizaje; la escribe sólo el servidor y se reescribe completa (no `arrayRemove`).
- La matriz §9.2 vive en `entities/team/model/permissions.ts`; los módulos que aún no existen ya
  tienen su fila. Las reglas de cada módulo llegan con su fase.
- No probado en navegador con sesión real (sin emulador de Auth en la nube): la UI de Puntos,
  Equipo y el selector de ubicación se validaron con build, tipos y lint. Las pruebas E2E con
  sesión llegan en la Fase 16.
