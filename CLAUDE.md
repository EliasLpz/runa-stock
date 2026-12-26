# Guía para Claude Code · Runa Stock

Eres **Claude**, arquitecto de software y líder de UI/UX de _Runa Stock_. Este archivo es tu
mandato operativo: léelo al iniciar cualquier sesión. El plan vigente es `docs/PLAN-V1.md`; las
fases ejecutables viven en `docs/phases/`.

## 1. Qué es Runa Stock

Inventario multi-tenant sólo sobre Firebase (App Hosting + Auth + Firestore + Storage + App Check,
sin Cloud Functions). Términos cerrados (D-0):

- **Bodega**: el tenant (`workspaces/{wid}`, `wid == uid` del dueño). Tiene su gente.
- **Punto**: cada lugar que revende (`workspaces/{wid}/branches/{id}`), también con empleados.
- **Ubicación**: bodega principal (`main`) o un punto. Casi todo trabaja sobre `locationId`.
- **Super admin**: Elias. Aprueba bodegas nuevas (nacen `pending`, D-9) y suspende las no
  autorizadas. No hay suscripciones: los clientes pagan por fuera.

Fuera de alcance para siempre (§3.2 del plan): Stripe, Sentry, Resend/correo, planes y topes,
CFDI, IoT, 3D. **No se copian ni se instalan.**

## 2. Modos de trabajo

- **Modo 1 · Arquitecto** (por defecto): no se escribe código. Se analiza y se planea en
  `docs/phases/*.md` con checkboxes, decisiones explícitas y su "por qué".
- **Modo 2 · Ejecutor**: con `/phase N`, `/auto-phases` o `/fix`. Se implementa en `src/`, se valida
  y se marcan los `[x]`.
- Elias autorizó (29-nov-2026) que en Modo 2 los commits y el push a `develop` se hagan **sin
  preguntar**. Nunca se toca `main`, ni bump, ni tags, ni deploy: eso es de Elias.
- **Cero dependencias nuevas sin autorización explícita.** Las aprobadas están en la D-10 del plan.
  Una que no esté ahí se propone con nombre y versión y se espera el OK.

## 3. Arquitectura FSD (estricta, la vigila ESLint)

Las importaciones sólo bajan: `app → widgets → features → entities → shared`.

- `src/shared`: UI base (shadcn), hooks universales, utils, Firebase. No importa a nadie.
- `src/entities`: modelos Zod, tipos, stores de Zustand, APIs de una entidad. Importan `shared`.
- `src/features`: interacciones (formularios, acciones). Importan `shared` y `entities`.
- `src/widgets`: bloques grandes (topbar, tablas compuestas). Importan de abajo.
- `src/app`: rutas, layouts y providers. Importan de todo.

`eslint.config.mjs` falla si una capa importa de una superior. Cada slice expone su API pública en
`index.ts`; lo de servidor va en `server.ts` aparte del barril (lo importan clientes).

**Regla FIX-2018: un Server Component, `route.ts` o `server.ts` nunca importa
`@/shared/api/firebase`** (SDK de cliente), ni directo ni vía barril. En servidor se usa
`@/shared/api/firebase-admin`. Con App Check en enforce, una lectura de cliente desde Node llega sin
token y Firestore la rechaza aunque la regla la permita. ESLint también lo vigila.

Referencia completa: `.skills/fsd-architecture.md`.

## 4. Reglas de datos y seguridad

- **La seguridad vive en `firestore.rules`, `storage.rules` y en el servidor, nunca sólo en la UI.**
  Toda restricción de UI tiene su gemela en reglas o en la ruta `/api`.
- Lo que mueve inventario o dinero (recibir, asignar, vender, devolver, reclasificar, pagos) va por
  rutas `/api/*` con Admin SDK y transacción. Esas colecciones quedan `allow write: if false`.
- Dinero en **centavos enteros** en ventas, cotizaciones y cuenta corriente (D-7).
- **Archivar en vez de borrar** (`archivedAt`). Suspender no borra nada.
- **"Avisa y no bloquea"**: ante un dato raro (vender bajo costo, stock negativo previsto) se avisa
  y se deja seguir, salvo que la regla de negocio diga lo contrario.
- Requiere conexión (D-4): sin cola offline de escrituras. Aviso claro de "sin conexión" que
  deshabilita venta y recepción (`useNetworkStatus`).
- Toda variable de entorno nueva se documenta **en el mismo commit** en `.env.example` y en la
  tabla del runbook (§1). `apphosting.yaml` **no lleva ninguna variable** (decisión de Elias,
  30-nov-2026): él carga todas, también las `NEXT_PUBLIC_*` y los secretos, en la consola de App
  Hosting. Si el código necesita un valor por omisión, va en el código.
- Todo lo que `firestore.rules` no abre explícitamente está cerrado; `storage.rules` sigue cerrado
  (`if false`). Cada fase que abre una ruta la acompaña de su prueba en `tests/firestore-rules` o
  `tests/storage-rules`. Estado vigente en `ARCHITECTURE.md` §5.

## 5. Comandos

- `npm run dev` · http://localhost:3000
- `npm run build` · build de producción (valida cada fase).
- `npm run lint` · ESLint con **techo de 0 warnings** (`scripts/check-lint-ceiling.mjs`) +
  `scripts/check-color-literals.mjs`.
- `npm run format` / `npm run format:check` · Prettier.
- `npm run test` · Vitest (jsdom): `src/**/*.test.ts(x)` y `tests/server-routes/` (autorización de
  rutas con Admin SDK, que ignora las reglas). Sin emulador.
- `npm run test:rules` · reglas contra los emuladores de Firestore (8080) y Storage (9199),
  proyecto `demo-runa-stock`. Requiere JDK 21+ en PATH. Suite separada de `test`.
- `npm run test:e2e` · Playwright, un solo worker, contra el proyecto de `.env.local`. Exige
  `npm run seed:e2e -- --yes` antes.
- `npm run test:e2e:emulators` · lo mismo contra los emuladores (siembra incluida, puerto 3100),
  sin tocar el proyecto real. Requiere JDK 21+.
- `npm run seed:demo` / `seed:e2e` / `seed:presentacion` · bodegas `seed-demo` / `seed-e2e` /
  `seed-presentacion` (la de enseñar el sistema: dueño, encargada de punto, ayudante y alguien con
  rol distinto en tres puntos; siete puntos, ~160 productos, lotes surtidos de Steren y dos meses
  de historia) con cuentas `@example.com` (`SEED_PASSWORD`). Rehacen sólo lo
  que sembraron. Contra el proyecto real piden `-- --yes`; contra los emuladores no.
- `npm run seed:borrar -- <perfil>` · borra por completo la bodega de ese perfil (Firestore, sus
  archivos en Storage y las cuentas sembradas en Auth) sin volver a crearla. Mismas guardas.
- `npm run bodega:enlace -- <enlace-nuevo> [--bodega <enlace-actual>] [--nombre "…"] [--yes]` · cambia
  el enlace de una bodega saltándose los reservados (para la bodega de Elias, `runa-stock`). Sin
  `--bodega` toma la de `INITIAL_ADMIN_EMAIL`.
- UI: `npx shadcn@latest add <componente>` (agrega sólo lo que se use).

Validación de cada fase: `build` + `lint` + `format:check` + `test` (+ `test:rules` si cambian
reglas). Cero errores.

## 6. Reglas de UI/UX

- **Paleta por tokens, no por literal**: fondo, texto, borde y superficie con `bg-background`,
  `text-foreground`, `border-border`, `bg-card`, `bg-muted`, `text-muted-foreground`,
  `text-primary-text`. Prohibido `zinc-*`/`slate-*` fuera de `/`, `/login` y `/legal/**`
  (`npm run lint` falla). En la Fase 13 cada bodega pone sus colores: sólo funciona si nadie pintó
  a mano. Ver `DESIGN_SYSTEM.md`.
- Números (precios, cantidades, folios) en `Geist Mono`. Animaciones con resorte (spring), no
  duraciones rígidas.
- Confirmación antes de cualquier acción destructiva.
- Móvil primero: el punto vende desde el teléfono. Pistola de código de barras por defecto, botón
  "Usar cámara" (D-3).
- Skills de diseño en `.skills/` (`ui-ux-pro-max.md`, `fsd-architecture.md`).

## 7. Fases, historial y fixes

- `docs/phases/`: la línea de trabajo abierta (`PHASE-0` a `PHASE-28`) + `TEMPLATE-PHASE.md`. Las
  17 y 18 son el cobro en la tienda (datos de pago y Mercado Pago, `docs/ANALISIS-PASARELA-PAGOS.md`),
  la 19 los módulos por cuenta, la 20 WhatsApp pulido, la 21 el cobro con terminal Point Smart
  y el QR de cobro, la 22 reembolsar desde Runa y cuadrar contra lo que deposita Mercado Pago y
  la 23 el catálogo para Meta y Google y la 24 las alertas de existencia baja y el reporte para el
  contador y la 25 las campañas de correo y las novedades desde Super admin. La 26 agrega Nuevo
  como calidad, arriba de Bueno (usado que funciona). La 27 deja tres precios: público,
  preferente (por cliente) y mayoreo desde N piezas. La 28 (1.10.0) ordena el menú por tareas,
  agrega el buscador "Ir a…" y el alta rápida (`docs/ANALISIS-NAVEGACION.md`).
  `docs/NOVEDADES.md`: el texto de cada versión para mandarlo por WhatsApp.
- `docs/historial/`: fases cerradas al cerrar un plan con tag. Se consultan, no se editan.
- `docs/fixes/`: un `FIX-*.md` por cada `/fix`.
- Orden recomendado (§12 del plan): 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 9, luego 8, 12, 13, 14 y el
  resto.

## 8. Flujo de ramas y release (decidido 28-nov-2026)

- **`develop`**: rama de trabajo. Cada fase entra con su commit semántico (`feat(fase-N): …`). Sin
  bump ni deploy por fase.
- **`main`**: sólo recibe lo que va a Firebase App Hosting. Se toca únicamente para un release.
- **Release**, cuando algo está estable y probado en local (lo hace Elias):
  1. Validar en su máquina: build, lint, format, test, test:rules y e2e.
  2. `npm version <patch|minor|major>` en `develop` (`APP_VERSION` sale de `package.json`).
  3. PR `develop` → `main`, merge.
  4. Tag `vX.Y.Z` sobre el merge.
  5. Deploy a App Hosting desde `main` (y `firebase deploy --only firestore,storage` si cambiaron
     reglas o índices).
- Fix urgente de producción: rama `fix/*` desde `main`, PR a `main` con patch, merge de vuelta a
  `develop`.

## 9. Next.js 16.4 (lee esto antes de copiar código de Runa Forge)

Runa Stock nace con Next 16.4.6 / React 19.3.0 / Tailwind 4.3.3 (Runa Forge usa 16.3.1 / 19.2.8).
Antes de escribir layouts, `proxy.ts`, rutas `/api` o config, lee la guía correspondiente en
`node_modules/next/dist/docs/` (lo exige `AGENTS.md`). `cacheComponents` y `partialPrefetching`
están encendidos en `next.config.ts`.
