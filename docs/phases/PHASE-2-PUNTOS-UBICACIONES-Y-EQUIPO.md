# Fase 2 · Puntos, ubicaciones y equipo

> Estado: abierta · Depende de: Fase 1 · Plan: §4.1, §9.2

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
- [ ] `branches/{id}`: name, contactName, phone, status (`active | suspended | archived`),
      defaultPaymentMode, createdAt.
- [ ] `members/{uid}`: status, email, displayName, access, locationIds, workspaceStatus,
      suspendedLocations[], invitedBy, invitedAt, expiresAt.
- [ ] Helpers: `member(wid)` (una lectura), `roleAt(wid, loc)`, `isMainAdmin(wid)`,
      `canAccessLocation(wid, loc)` (miembro activo + bodega activa + ubicación no suspendida).
- [ ] `branches`: lectura para miembros de la bodega; escritura solo dueño/admin `main`.
- [ ] `members`: lectura de sí mismo; dueño/admin `main` leen todos; admin de punto lee los de su
      punto. Escritura solo vía `/api` (`allow write: if false`).
- [ ] `test:rules`: un miembro de "Tía" no lee datos de "Papás"; la mamá con acceso a ambas lee las
      dos; punto suspendido corta solo ese punto.

### 2. Servidor
- [ ] `POST/PATCH/DELETE /api/workspace/members` (invitar, cambiar acceso, quitar) con D-2.4 y la
      guarda de "no dejar la bodega sin admin `main`".
- [ ] `POST /api/workspace/accept-invite` (de Runa, con `access`).
- [ ] `POST /api/workspace/branches/{id}/status` (dueño/admin `main` y super admin).
- [ ] `tests/server-routes/`: admin de punto no puede invitar a `main` ni a otro punto; cross-tenant.

### 3. Entidades y features
- [ ] `entities/branch`, `entities/member` (esquema + api + hooks).
- [ ] `entities/location`: `useActiveLocation()`, `useMyLocations()`, tipo `LocationId`.
- [ ] `entities/team/model/permissions.ts`: matriz §9.2 del plan (módulo × tipo de ubicación × rol)
      + `SECTION_PERMISSIONS`; espejo cliente de `canAccessLocation`.
- [ ] `features/team`: invitar, editar acceso por ubicación, quitar.

### 4. UI
- [ ] Pantalla Puntos: lista, alta, editar, suspender/archivar (confirmación).
- [ ] Pantalla Equipo: miembros con chips de ubicación→rol; invitar con selección de ubicaciones.
- [ ] Selector de ubicación en topbar; sidebar filtrado por `permissions.ts`.
- [ ] `ModuleGuard` por módulo y ubicación activa.

### 5. Cierre
- [ ] build · lint · format · test · test:rules.
- [ ] Commit `feat(fase-2): puntos, miembros multi-ubicación y equipo`.
