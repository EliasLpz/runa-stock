# Fase 16 · Cierre V1

> Estado: release `v1.0.0` el 30-nov-2026; faltan App Check y el deploy (Elias) · Depende de: todas · Plan: §12

## Tareas atómicas

- [x] `scripts/seed.ts` con perfiles `demo` (bodega ficticia con 2 puntos, una caja surtida, ventas,
      deuda) y `e2e`. Sin datos reales de Charly.
- [x] e2e: recepción → asignación → venta en punto → pago → saldo en cero; ticket → venta.
- [x] Guía de uso (páginas por módulo) y landing mínima de Runa Stock.
- [x] Textos legales completos con [CONFIRMAR]; `LEGAL_TERMS_VERSION` final.
- [ ] App Check: monitor una semana → enforce (checklist en el runbook §4). **Elias.**
- [x] Auditoría de reglas: cada colección con su `match` explícito y su prueba.
- [x] Release: `npm version 1.0.0`, PR `develop` → `main` y tag `v1.0.0` (30-nov-2026, autorizado por
      Elias para este release).
- [ ] Deploy a App Hosting desde `main` y `firebase deploy --only firestore,storage`. **Elias.**

## Notas de ejecución (29-nov-2026)

- **D-16.1 · La siembra usa las funciones de servidor.** `scripts/seed.ts` (perfiles `demo` y
  `e2e`) escribe cuentas, bodega, puntos, gente y catálogo directo con el Admin SDK, y todo lo que
  mueve inventario o dinero (compras, recepciones, asignaciones, ventas, abonos, tiendas) con las
  mismas funciones que usan las rutas `/api`. Corre con `tsx --conditions=react-server` para que
  `server-only` no truene fuera de Next. Bodegas `seed-demo` / `seed-e2e` con `seedProfile`:
  volver a correrlo borra y rehace sólo esa bodega; si el id existe sin la marca, aborta. Cuentas
  `@example.com` con `SEED_PASSWORD`. Nada de Charly ni de Héctor.
- **D-16.2 · e2e también contra emuladores.** `NEXT_PUBLIC_USE_FIREBASE_EMULATORS=true` conecta el
  SDK de cliente a Auth/Firestore/Storage locales (sólo en localhost; la CSP los abre sólo fuera de
  producción). `npm run test:e2e:emulators` levanta los emuladores, siembra `e2e` y corre Playwright
  en el puerto 3100 sin tocar el proyecto real. `firebase.json` suma el emulador de Auth (9099).
  Los tres specs (`home`, `flujo-punto`, `ticket-venta`) pasan así.
- **Specs:** `flujo-punto.spec.ts` (recibe OC-0001 → asigna 2 a crédito a $70 → el punto recibe y
  vende con la venta rápida → la bodega cobra $140 → saldo $0.00) y `ticket-venta.spec.ts`
  (pedido anónimo en la tienda → Entregar y registrar venta → la venta queda ligada al ticket).
- **Arreglo que salió de los e2e:** "Cargar sus productos" (venta desde un ticket) se podía tocar
  antes de que llegaran las existencias y no cargaba nada; ahora espera a tenerlas.
- **Guía:** `/guia` y `/guia/{modulo}` (12 módulos, contenido en `src/shared/config/guide-content.ts`),
  enlazada desde la landing y la navegación del panel. `guia` y `ayuda` quedan reservados como
  username y `/guia` no se reescribe en dominios propios.
- **Legales:** términos con tienda en línea, dominio propio, uso aceptable, baja y ley aplicable;
  privacidad con clientes de la tienda (la bodega es responsable), almacenamiento del navegador,
  reCAPTCHA, ubicación y conservación. Los `[CONFIRMAR]` se llenaron con los datos de Elias (29-nov): responsable, correo, pago
  mensual o anual por transferencia con IVA y CFDI a pedido, límite de 12 meses de pagos, borrado a
  30 días y registros fiscales 5 años (art. 30 CFF), tribunales de Pachuca.
  `LEGAL_TERMS_VERSION = "2026-12-01.2"`: todas las cuentas vuelven a aceptar una vez.
- **Auditoría de reglas:** `barcodeIndex`, `serialIndex`, `counters` y `publicListings` pasan de
  "cerradas por el comodín" a `match` explícito con `if false` (mismo efecto, hay que desplegar).
  `tests/audit/rules-coverage.test.ts` (corre con `npm run test`) revisa que cada colección que usa
  `src/` tenga su `match` y aparezca en `tests/firestore-rules`.
- **Runbook:** §4 App Check con checklist (registrar, monitor, una semana, enforce, cómo
  revertir), §7 incidentes y §8 siembra y e2e.
