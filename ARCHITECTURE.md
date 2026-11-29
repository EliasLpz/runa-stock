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
  `allow write: if false` en reglas. Las rutas autentican con `verifyRequestUser` (ID token en
  `Authorization: Bearer`) y se prueban en `tests/server-routes/`.

## 5. Reglas (estado actual)

Fase 0: `firestore.rules` y `storage.rules` cerrados por completo (`allow read, write: if false`),
probado en `tests/firestore-rules/closed.test.ts` y `tests/storage-rules/closed.test.ts`. Las
reglas reales empiezan en la Fase 1 (identidad, workspaces, suspensión) y la Fase 2 (matriz de
roles por ubicación, §9.2 del plan).

## 6. Lecturas y caché

- React Query con `staleTime` de 60 s; la fábrica CRUD invalida la caché de su subcolección tras
  cada escritura. `subscribe` sólo donde el tiempo real se justifica.
- Firestore con caché persistente multi-pestaña (lectura). **Sin cola offline de escrituras**
  (D-4): la app requiere conexión.
- `permission-denied` se registra y no se le anuncia al usuario (FIX-2512): es un defecto nuestro.

## 7. Observabilidad

`shared/lib/logger.ts`: en desarrollo, salida con sitio de llamada; en producción una línea por
`console.error` (Cloud Logging de App Hosting en servidor). Sin proveedor externo. Nunca se
registran payloads con datos de clientes de una bodega.

## 8. Seguridad de transporte

`next.config.ts` manda CSP, HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy` y COOP
`same-origin-allow-popups` (login con Google por popup). App Check con reCAPTCHA v3, monitor
primero y enforce después (`docs/RUNBOOK-PRODUCCION.md`).
