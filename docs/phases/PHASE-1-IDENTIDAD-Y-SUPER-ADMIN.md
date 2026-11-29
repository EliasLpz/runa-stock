# Fase 1 · Identidad, bodegas y super admin

> Estado: abierta · Depende de: Fase 0 · Rama: `develop` · Plan: `docs/PLAN-V1.md` §4.1, §9.1

## Por qué

Que alguien se registre, tenga su bodega y que tú, como super admin, decidas quién la puede usar.
Aquí se corrige el hallazgo de Runa Forge: la suspensión vivía solo en la UI.

## Decisiones de la fase

- **D-1.1** `workspaceId == uid del dueño` (igual que Runa). Una bodega propia por cuenta.
- **D-1.2 (D-9 del plan)** Una bodega nueva nace `status: 'pending'`. Solo el super admin la pasa a
  `active`. Controlado por el flag global `requireWorkspaceApproval` (default `true`); con `false`
  nace `active`.
- **D-1.3** La suspensión se resuelve en reglas y servidor, nunca solo en UI. Estados de bodega:
  `pending | active | suspended`. Estados de usuario: `active | suspended`.
- **D-1.4** Para no sumar lecturas en reglas, el estado de la bodega se **denormaliza** en cada
  `members/{uid}.workspaceStatus` (lo escribe el servidor al cambiarlo). El dueño se resuelve leyendo
  `workspaces/{wid}` directamente.
- **D-1.5** Login: correo+contraseña y Google por `signInWithPopup` (no redirect).

## Fuera de alcance

- Puntos y miembros con ubicación (Fase 2). Theming (13). Dominios (14). Overrides de flags (15).

## Tareas atómicas

### 1. Datos y reglas

- [ ] `users/{uid}`: email, username, displayName, roles (`admin`), status, legalAcceptedAt/Version,
      memberships (caché), createdAt. Esquema Zod en `entities/user`.
- [ ] `workspaces/{wid}`: name, ownerId, status, settings, createdAt, approvedAt/By,
      suspendedAt/By/reason.
- [ ] `usernames/{slug}` namespace único (copiar de Runa 60.1).
- [ ] `appConfig/featureFlags` con `requireWorkspaceApproval` y los flags de módulos del dominio.
- [ ] Helpers en `firestore.rules`: `isAuthenticated`, `isOwner`, `isPlatformAdmin`
      (con `exists()`), `isActiveUser` (lee `users/{uid}.status`), `isWorkspaceActive(wid)`.
- [ ] `users`: create acotado (no puede traer `roles`, `status` distinto de `active`); update sin
      tocar `roles`/`status`.
- [ ] `workspaces`: create solo por el dueño, con `status == 'pending'` (o `active` si el flag está
      apagado — validar contra `appConfig`); `status`, `approved*`, `suspended*` solo los escribe el
      super admin.
- [ ] `test:rules`: un dueño con bodega `pending` o `suspended` no lee ni escribe nada de su bodega;
      un usuario `suspended` no lee nada; el super admin lee todo.

### 2. Servidor

- [ ] `verifyRequestUser` rechaza usuarios `suspended` (403).
- [ ] `POST /api/admin/workspaces/{wid}/status` (`approve | suspend | reactivate`, con motivo):
      actualiza la bodega y, en el mismo batch, `workspaceStatus` de todos sus miembros. Solo super admin.
- [ ] `POST /api/admin/users/{uid}/status` (`suspend | reactivate`).
- [ ] Siembra de super admin con `INITIAL_ADMIN_EMAIL` en el primer login (patrón de Runa).
- [ ] `tests/server-routes/`: un no-admin recibe 403; suspender bodega propaga a miembros.

### 3. Sesión y alta

- [ ] `SessionProvider` + `ensureUserProfile` (crea `users` + `workspaces` en el primer login).
- [ ] `useCurrentWorkspaceId()` y selector de workspace persistido (de Runa).
- [ ] `AuthGuard` + `AppLayout` en `/[slug]/(private)/…`.
- [ ] `LegalAcceptanceGate` con `LEGAL_TERMS_VERSION = '2026-12-01.1'` y textos `[CONFIRMAR]`.

### 4. UI

- [ ] `/login`, `/reset-password` (correo nativo de Firebase Auth), registro.
- [ ] Pantalla "Tu bodega está en revisión" para `pending`, y "Bodega suspendida" para `suspended`.
- [ ] `/admin`: tabla de bodegas (filtro por estado, aprobar/suspender/reactivar con motivo y
      confirmación), tabla de usuarios, editor de feature flags globales.
- [ ] Sidebar y topbar base; insignia de rol.

### 5. Cierre

- [ ] build · lint · format · test · test:rules (Elias).
- [ ] Commit `feat(fase-1): identidad, bodegas con aprobación y super admin`.
- [ ] Queda abierto y es del titular: desplegar reglas; configurar `INITIAL_ADMIN_EMAIL` en App
      Hosting; activar proveedores de Auth (correo, Google) en la consola.
