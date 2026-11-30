# Fase 11 · Solicitudes de punto

> Estado: cerrada (29-nov-2026) · Depende de: Fase 6 · Plan: §4.8

## Decisiones de la fase

- **D-11.1** `branchRequests`: `restock` (producto + cantidad) o `ask` (texto libre).
- **D-11.2** El punto ve la disponibilidad de `main` con **cantidades y sin precios** (D-5), servida
  por `/api/inventory/availability` (no expone costos aunque la colección los tenga cerca).
- **D-11.3** Una `restock` aceptada se convierte en asignación con las líneas precargadas.

## Tareas atómicas

- [x] Esquema + reglas (el punto crea las suyas; `main` responde).
- [x] `GET /api/inventory/availability`.
- [x] `features/branch-requests`: pedir, preguntar, bandeja de la bodega, responder, convertir.
- [x] Indicador de pendientes en el sidebar.
- [x] build · lint · format · test · test:rules · commit `feat(fase-11): …`.

## Notas de ejecución (29-nov-2026)

- **D-11.4 · Pedir y contestar van por reglas, surtir por servidor.** El punto crea la solicitud
  con el SDK de cliente (`createdAt == request.time`, `open`, a su nombre) y la principal contesta
  o dice que no con `updateDoc` (admin o ventas). Ninguna de las dos mueve inventario ni dinero.
  `fulfilled` sólo lo escribe `/api/transfers` dentro de la transacción de la asignación.
- **D-11.5 · Convertir = abrir la asignación precargada.** "Surtir con asignación" abre el diálogo
  de la Fase 6 con el punto, las líneas y las cantidades pedidas; el precio sale del sugerido para
  el punto (último precio o margen), como cualquier asignación. Las series se preseleccionan con las
  primeras disponibles. La asignación guarda `requestId`; al **enviarla** la solicitud pasa a
  "Surtida" con su `transferId`. Un borrador no la cierra. El servidor rechaza ligarla a otro punto,
  a una pregunta, a una que se dijo que no o a una ya surtida por otra asignación.
- **D-11.6 · Disponibilidad:** `GET /api/inventory/availability` devuelve productos activos con
  existencia en la principal en `good` o `detail`: nombre, categoría, condición y cantidad. Nada de
  costos ni precios. Lo pide cualquiera con una ubicación activa en la bodega.
- **Estados:** Pendiente (`open`) → Contestada (sigue surtible) → Surtida o No se surte (cerradas).
- **Pendientes en la navegación:** en la principal, "Solicitudes" lleva el número de pendientes
  (punto en la barra inferior del teléfono). Comparte la suscripción con la bandeja.
- Pruebas: `tests/firestore-rules/branch-requests.test.ts`, `tests/server-routes/transfers.test.ts`
  (disponibilidad y surtido), `features/branch-requests/model/lines.test.ts`.
