# Fase 14 · Dominios propios por bodega

> Estado: abierta · Depende de: Fase 13 · Plan: §6

## Decisiones de la fase

- **D-14.1** `domains/{hostname}` → `{ workspaceId, status }`, solo super admin.
- **D-14.2** `src/proxy.ts` lee `Host`; dominio de cliente → reescritura a `/b/[slug]/…`. Leer la guía
  `node_modules/next/dist/docs/01-app/01-getting-started/16-proxy.md` antes de escribirlo.
- **D-14.3** Login acotado: sin membresía activa en esa bodega → `signOut` + mensaje. Es experiencia,
  no seguridad; la seguridad son las reglas.
- **D-14.4** Google solo por popup.

## Tareas atómicas

- [ ] [VERIFICAR] tope de dominios por backend de App Hosting y soporte de comodín.
- [ ] Colección + reglas + panel en `/admin` (alta, estado, checklist de las tres altas manuales).
- [ ] `proxy.ts` con caché corta del mapa de dominios (Admin SDK vía ruta interna).
- [ ] Login de dominio con marca de la bodega y verificación de membresía.
- [ ] `docs/RUNBOOK-PRODUCCION.md`: alta de dominio (App Hosting, Auth authorized domains,
      clave reCAPTCHA) y cómo revertir.
- [ ] Pruebas del ruteo por host (unitarias de la función de resolución).
- [ ] build · lint · format · test · commit `feat(fase-14): …`.
- [ ] Queda abierto y es del titular: dar de alta el primer dominio real.
