# Fase 15 · Feature flags por bodega

> Estado: abierta · Depende de: Fase 1 · Plan: §9.1

## Decisiones de la fase

- **D-15.1** Resolución: `workspaces.featureOverrides[key] ?? appConfig.featureFlags[key]`.
- **D-15.2** Solo super admin escribe overrides; `assert-feature-enabled` en servidor los respeta.

## Tareas atómicas

- [ ] Esquema + reglas (`featureOverrides` protegido).
- [ ] `useFeatureFlags(workspaceId)` y `assertFeatureEnabled(key, wid)`.
- [ ] Panel en `/admin` por bodega: heredado / encendido / apagado.
- [ ] Pruebas de resolución y de ruta con flag apagado (403).
- [ ] build · lint · format · test · test:rules · commit `feat(fase-15): …`.
