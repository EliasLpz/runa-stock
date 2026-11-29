# Fase 11 · Solicitudes de punto

> Estado: abierta · Depende de: Fase 6 · Plan: §4.8

## Decisiones de la fase

- **D-11.1** `branchRequests`: `restock` (producto + cantidad) o `ask` (texto libre).
- **D-11.2** El punto ve la disponibilidad de `main` con **cantidades y sin precios** (D-5), servida
  por `/api/inventory/availability` (no expone costos aunque la colección los tenga cerca).
- **D-11.3** Una `restock` aceptada se convierte en asignación con las líneas precargadas.

## Tareas atómicas

- [ ] Esquema + reglas (el punto crea las suyas; `main` responde).
- [ ] `GET /api/inventory/availability`.
- [ ] `features/branch-requests`: pedir, preguntar, bandeja de la bodega, responder, convertir.
- [ ] Indicador de pendientes en el sidebar.
- [ ] build · lint · format · test · test:rules · commit `feat(fase-11): …`.
