# Fase 13 · Theming por bodega

> Estado: abierta · Depende de: Fase 1 · Plan: §8

## Decisiones de la fase

- **D-13.1** `workspaces.theme: { primary, secondary, accent, colorScheme, logoUrl }`, copiado al
  storefront público.
- **D-13.2** Se inyecta como variables CSS que alimentan los tokens existentes; ningún componente
  conoce colores de cliente; `check-color-literals` sigue vigente.
- **D-13.3** Contraste WCAG AA calculado; avisa y no bloquea.
- **D-13.4** Puntos heredan el tema; `settings.labels` opcional para que el dueño diga "sucursal".

## Tareas atómicas

- [ ] Esquema + reglas (solo dueño/admin `main`).
- [ ] `shared/lib/contrast.ts` + pruebas; generador de escala desde un hex.
- [ ] Logo en `workspaces/{wid}/branding/` con `storage.rules`.
- [ ] Pantalla de marca con vista previa en vivo (panel y tienda).
- [ ] build · lint · format · test · test:rules · commit `feat(fase-13): …`.
