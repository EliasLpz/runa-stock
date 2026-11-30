# Fase 15 · Feature flags por bodega

> Estado: cerrada (29-nov-2026) · Depende de: Fase 1 · Plan: §9.1

## Decisiones de la fase

- **D-15.1** Resolución: `workspaces.featureOverrides[key] ?? appConfig.featureFlags[key]`.
- **D-15.2** Solo super admin escribe overrides; `assert-feature-enabled` en servidor los respeta.

## Tareas atómicas

- [x] Esquema + reglas (`featureOverrides` protegido).
- [x] `useFeatureFlags(workspaceId)` y `assertFeatureEnabled(key, wid)`.
- [x] Panel en `/admin` por bodega: heredado / encendido / apagado.
- [x] Pruebas de resolución y de ruta con flag apagado (403).
- [x] build · lint · format · test · test:rules · commit `feat(fase-15): …`.

## Notas de ejecución (29-nov-2026)

- **D-15.3 · La aprobación de bodegas nuevas no se ajusta por bodega.** `requireWorkspaceApproval`
  decide cómo nace una bodega que todavía no existe, así que sólo es global. Las demás
  (`WORKSPACE_FLAG_KEYS`) se pueden fijar por bodega.
- **D-15.4 · El apagado global gana siempre** (decidido por Elias el 30-nov-2026; antes la
  bodega ganaba en los dos sentidos). Una bodega sólo puede quedar con un módulo **apagado**
  aunque la global siga encendida; si la global lo apaga, queda apagado en todas, diga lo que diga
  la bodega. Es el interruptor de incidentes de la plataforma. El panel ofrece "Como la global /
  Apagado"; un `true` guardado de antes se lee como "hereda" y no enciende nada.
- **Reglas sin cambio:** `featureOverrides` ya quedaba fuera de lo que el dueño puede tocar
  (`affectedKeys().hasOnly(['name', 'settings', 'updatedAt'])`) y del alta; el super admin no
  escribe bodegas desde el cliente. Lo escribe `POST /api/admin/workspaces/{wid}/features`
  (`true`/`false` fija, `null` hereda; sella `featureOverridesUpdatedAt/By`). Sin deploy de reglas.
- **Servidor:** `assertFeatureEnabled(flag, overrides)` resuelve con `resolveFeatureFlags`.
  `guardInventory` (todas las rutas de módulos) revisa la bandera después de cargar la bodega, con
  sus overrides; responde 404 como antes. La tienda pública (`loadPublicStore`) también.
- **Cliente:** `useWorkspaceFeatureFlags(workspaceId)` (entities/workspace) para la navegación y
  la venta rápida. En `/admin` → Bodegas, botón "Módulos" por bodega con "Como la global /
  Encendido / Apagado" y lo efectivo de cada uno.
- Pruebas: `entities/feature-flags/model/feature-flags.test.ts` (resolución),
  `tests/server-routes/feature-overrides.test.ts` (ruta del super admin y 404 con la bandera de la
  bodega), `tests/firestore-rules/workspaces.test.ts` (nadie escribe `featureOverrides`).
