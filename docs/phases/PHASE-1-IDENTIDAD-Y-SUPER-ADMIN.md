# Fase 1 · Identidad, bodegas y super admin

> Estado: cerrada (29-nov-2026) · Depende de: Fase 0 · Rama: `develop` · Plan: `docs/PLAN-V1.md` §4.1, §9.1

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

- [x] `users/{uid}`: email, username, displayName, roles (`admin`), status, legalAcceptedAt/Version,
      memberships (caché), createdAt. Esquema Zod en `entities/user`.
- [x] `workspaces/{wid}`: name, ownerId, status, settings, createdAt, approvedAt/By,
      suspendedAt/By/reason.
- [x] `usernames/{slug}` namespace único (copiar de Runa 60.1).
- [x] `appConfig/featureFlags` con `requireWorkspaceApproval` y los flags de módulos del dominio.
- [x] Helpers en `firestore.rules`: `isAuthenticated`, `isOwner`, `isPlatformAdmin`
      (con `exists()`), `isActiveUser` (lee `users/{uid}.status`), `isWorkspaceActive(wid)`.
- [x] `users`: create acotado (no puede traer `roles`, `status` distinto de `active`); update sin
      tocar `roles`/`status`.
- [x] `workspaces`: create solo por el dueño, con `status == 'pending'` (o `active` si el flag está
      apagado — validar contra `appConfig`); `status`, `approved*`, `suspended*` solo los escribe el
      super admin.
- [x] `test:rules`: un dueño con bodega `pending` o `suspended` no lee ni escribe nada de su bodega;
      un usuario `suspended` no lee nada; el super admin lee todo.

### 2. Servidor

- [x] `verifyRequestUser` rechaza usuarios `suspended` (403).
- [x] `POST /api/admin/workspaces/{wid}/status` (`approve | suspend | reactivate`, con motivo):
      actualiza la bodega y, en el mismo batch, `workspaceStatus` de todos sus miembros. Solo super admin.
- [x] `POST /api/admin/users/{uid}/status` (`suspend | reactivate`).
- [x] Siembra de super admin con `INITIAL_ADMIN_EMAIL` en el primer login (patrón de Runa).
- [x] `tests/server-routes/`: un no-admin recibe 403; suspender bodega propaga a miembros.

### 3. Sesión y alta

- [x] `SessionProvider` + `ensureUserProfile` (crea `users` + `workspaces` en el primer login).
- [x] `useCurrentWorkspaceId()` y selector de workspace persistido (de Runa).
- [x] `AuthGuard` + `AppLayout` en `/[slug]/(private)/…`.
- [x] `LegalAcceptanceGate` con `LEGAL_TERMS_VERSION = '2026-12-01.1'` y textos `[CONFIRMAR]`.

### 4. UI

- [x] `/login`, `/reset-password` (correo nativo de Firebase Auth), registro.
- [x] Pantalla "Tu bodega está en revisión" para `pending`, y "Bodega suspendida" para `suspended`.
- [x] `/admin`: tabla de bodegas (filtro por estado, aprobar/suspender/reactivar con motivo y
      confirmación), tabla de usuarios, editor de feature flags globales.
- [x] Sidebar y topbar base; insignia de rol.

### 5. Cierre

- [x] build · lint · format · test · test:rules (en la nube; Elias repite en su máquina).
- [x] Commit `feat(fase-1): identidad, bodegas con aprobación y super admin`.
- [ ] **Titular:** desplegar reglas (tras `git pull`); configurar `INITIAL_ADMIN_EMAIL` en App
      Hosting; activar proveedores de Auth (correo, Google) en la consola. Texto original:: desplegar reglas; configurar `INITIAL_ADMIN_EMAIL` en App
      Hosting; activar proveedores de Auth (correo, Google) en la consola.

## Notas de ejecución (29-nov-2026)

- **Super admin sin escritura de cliente.** En Runa Forge el cliente se ponía `roles` en el primer
  login. Aquí `firestore.rules` rechaza cualquier alta con roles y el rol lo pone
  `POST /api/account/bootstrap` (Admin SDK) sólo si el correo del token es `INITIAL_ADMIN_EMAIL` y
  está verificado. Ese mismo paso aprueba la bodega propia del super admin.
- **`authorizeRequest`** sustituye a `verifyRequestUser` en toda ruta de negocio: token (401),
  cuenta suspendida (403), super admin opcional (403). `verifyRequestUser` queda sólo para rutas que
  deban responder antes de que exista el perfil.
- **El slug de la URL decide la bodega.** `/{slug}/…` → `usernames/{slug}.ownerId` = `workspaceId`
  (D-1.1). `WorkspaceGate` lo publica en `useCurrentWorkspaceStore`; nada deriva la bodega de la
  sesión. "Selector persistido" = última bodega visitada por cuenta (`rs:lastWorkspace:{uid}`),
  usada al iniciar sesión; el selector visible llega con la Fase 2 (varias bodegas por persona).
- **Slugs en minúsculas.** Los sufijos de desempate del username salían del uid tal cual (con
  mayúsculas). Ahora van en minúsculas y con tope de 40, igual que `isValidSlug` en las reglas.
- **Un perfil que no pasa el esquema no cae a un default permisivo** (en Runa un fallback mostraba
  activa a una cuenta suspendida): se trata como "sin perfil" y las reglas deciden.
- Los miembros (`members/{uid}.workspaceStatus`) todavía no existen; la propagación ya está escrita
  y probada para cuando la Fase 2 los cree.
- `/legal/*`: textos en borrador con `[CONFIRMAR]` (responsable, domicilio, correo, pago).
- Build en la nube: sin `.env.local` el SDK de cliente falla al prerenderizar (`auth/invalid-api-key`).
  Se validó con valores de relleno; en tu máquina usa tu `.env.local` y en App Hosting faltan
  `API_KEY`, `STORAGE_BUCKET` y `APP_ID` (ya listados como pendientes de Fase 0).
