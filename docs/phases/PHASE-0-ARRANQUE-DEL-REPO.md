# Fase 0 · Arranque del repo

> Estado: abierta · Depende de: — · Rama: `develop` (se crea aquí) · Plan: `docs/PLAN-V1.md`

## Por qué

El repo es un `create-next-app` con la configuración de Firebase recién agregada (`44a1a1c`). Antes
de cualquier dominio hay que dejar el esqueleto de Runa Forge: FSD en `src/`, herramientas de
calidad, pruebas, docs y el flujo de ramas. Nada de negocio entra en esta fase.

## Decisiones de la fase

- **D-0.1 Copia por lista blanca.** Solo se copia de Runa Forge lo listado aquí; nada de Stripe,
  Sentry, Resend, 3D, planes ni IoT. Si algo copiado importa algo de esa lista, se corta el import, no
  se trae la dependencia.
- **D-0.2 Versiones del repo nuevo mandan.** Next 16.4.6 / React 19.3.0 / Tailwind 4.3.3. Todo lo
  copiado se valida contra `node_modules/next/dist/docs/` (lo exige `AGENTS.md`).
- **D-0.3 Techo de lint en 0** desde el primer commit.
- **D-0.4 Flujo de ramas** (§ Flujo de ramas del plan): todo entra a `develop`; `main` solo recibe
  merges de release con bump y deploy.

## Fuera de alcance

- Auth, workspaces, reglas reales (Fase 1). Cualquier pantalla de negocio.

## Tareas atómicas

### 1. Ramas y seguridad inmediata
- [x] Crear `develop` desde `main` (`44a1a1c`). Toda fase trabaja ahí. (28-nov-2026)
- [ ] Publicar `develop` en `origin` (con OK de Elias).
- [ ] **Cerrar `firestore.rules`**: hoy es la plantilla de modo prueba (`allow read, write` para
      cualquiera hasta el 28-dic-2026). Reemplazar por `allow read, write: if false;` hasta la Fase 1.
      Si ya se desplegó, desplegar la versión cerrada (`firebase deploy --only firestore:rules`) — lo
      hace Elias.
- [ ] Agregar `storage` a `firebase.json` con `storage.rules` cerrado (`if false`).
- [ ] Agregar bloque `emulators` (firestore 8080, storage 9199, ui) a `firebase.json`.
- [ ] `.firebaserc` con `"default": "runa-stock"` (confirmado por Elias: proyecto `runa-stock`,
      número 5360005604).

### 2. Estructura FSD
- [ ] Mover `app/` a `src/app/`; `tsconfig.json` `@/*` → `./src/*`.
- [ ] Crear `src/shared/{ui,lib,api}`, `src/entities`, `src/features`, `src/widgets` con `index.ts`
      donde aplique.
- [ ] Regla de imports por capa en ESLint (la que usa Runa).

### 3. Dependencias (autorizadas por Elias el 28-nov-2026, D-10)
- [ ] Runtime: `firebase`, `firebase-admin`, `server-only`, `zod`, `react-hook-form`,
      `@hookform/resolvers`, `@tanstack/react-query`, `zustand`, `radix-ui`, `shadcn`,
      `class-variance-authority`, `clsx`, `tailwind-merge`, `tw-animate-css`, `lucide-react`,
      `framer-motion`, `sonner`, `vaul`, `next-themes`.
- [ ] `@react-pdf/renderer` y `@dnd-kit/*` se instalan en la fase que los usa (6/8 y 12), no aquí.
- [ ] Dev: `prettier`, `eslint-config-prettier`, `vitest`, `@vitejs/plugin-react`, `jsdom`,
      `@testing-library/react`, `@testing-library/jest-dom`, `@firebase/rules-unit-testing`,
      `firebase-tools`, `@playwright/test`, `tsx`.
- [ ] Anotar en el commit las versiones exactas instaladas.

### 4. Copia desde Runa Forge (lista blanca)
- [ ] `shared/ui`: solo los primitivos shadcn que use la Fase 1 (button, input, label, card, dialog,
      alert-dialog, dropdown-menu, sonner, skeleton, badge, select, tabs, sheet). El resto se agrega
      cuando se use.
- [ ] `shared/lib`: `utils`, `money` (+ test), `format`, `logger` **sin Sentry** (misma API
      `error/ignored/fetchError`, a consola), `verifyRequestUser`, `exportToCsv`, `slugify`,
      `phone` (+ test), `whatsapp`, `color-scheme*`, `app-version`, `firestore-errors`.
- [ ] `shared/api`: `firebase` (cliente + App Check), `firebase-admin`, `firestore` (factory
      `createWorkspaceSubcollectionApi` **sin `countField`**), `storage`, `assert-feature-enabled`.
- [ ] `scripts/check-lint-ceiling.mjs` (techo 0) y `scripts/check-color-literals.mjs` (rutas de
      marca: `/`, `/login`, `/legal/**`).
- [ ] `.prettierrc.json`, `.prettierignore`, `vitest.config.ts`, `vitest.setup.ts`,
      `vitest.rules.config.ts`, `vitest.server-only-stub.ts`, `playwright.config.ts`.
- [ ] `next.config.ts`: cabeceras de seguridad y CSP de Runa **sin** `*.sentry.io`, con el
      `authDomain` del proyecto nuevo en `frame-src`; sin `withSentryConfig`, sin MDX.
- [ ] Verificar que nada copiado importe `stripe`, `resend`, `@sentry/*`, `three`.

### 5. Scripts de `package.json`
- [ ] `lint` = ESLint con techo + `check-color-literals`; `format`, `format:check`, `test`,
      `test:watch`, `test:rules` (emulador, project `demo-runa-stock`), `test:e2e`,
      `seed:demo`, `seed:e2e` (el seed se escribe en la Fase 16; dejar el script apuntando a un stub).

### 6. Configuración y entorno
- [ ] `.gitignore`: agregar `!.env.example` (hoy `.env*` lo ignora).
- [ ] `.env.example` con: `NEXT_PUBLIC_FIREBASE_{API_KEY,AUTH_DOMAIN,PROJECT_ID,STORAGE_BUCKET,
      MESSAGING_SENDER_ID,APP_ID}`, `NEXT_PUBLIC_ENABLE_APP_CHECK`, `NEXT_PUBLIC_RECAPTCHA_SITE_KEY`,
      `NEXT_PUBLIC_APPCHECK_DEBUG_TOKEN` (solo local), `FIREBASE_CLIENT_EMAIL`,
      `FIREBASE_PRIVATE_KEY` (solo local), `INITIAL_ADMIN_EMAIL`, `NEXT_PUBLIC_APP_URL`.
- [ ] `apphosting.yaml`: declarar las `NEXT_PUBLIC_*` con `availability: [BUILD, RUNTIME]`
      (se inlinean en build; fijarlas solo en runtime las deja vacías sin error).

### 7. Docs y comandos de agente
- [ ] `CLAUDE.md` nuevo: mandato, FSD, comandos, reglas UI, modos Arquitecto/Ejecutor, flujo de ramas,
      regla "un Server Component nunca importa `@/shared/api/firebase`" (FIX-2018).
- [ ] Conservar el bloque `nextjs-agent-rules` de `AGENTS.md`.
- [ ] `ARCHITECTURE.md`, `PRD.md`, `DESIGN_SYSTEM.md` (versión inicial), `docs/PLAN-V1.md`
      (copia de `PLAN-V1-RUNA-STOCK.md`), `docs/RUNBOOK-PRODUCCION.md` (vacío con secciones).
- [x] `docs/phases/` con estas fases + `TEMPLATE-PHASE.md`, y `docs/PLAN-V1.md`. (28-nov-2026)
- [ ] `docs/historial/`, `docs/fixes/`.
- [ ] `.claude/commands/{phase,fix,auto-phases}.md` adaptados (sin referencias a Stripe/landing de Runa).
- [ ] `.skills/` de diseño copiadas tal cual.

### 8. Página mínima
- [ ] `src/app/page.tsx` placeholder con la marca Runa Stock y versión (`APP_VERSION`).
- [ ] Theming base: `next-themes`, tokens en `globals.css` (claro/oscuro), Geist + Geist Mono.

### 9. Cierre
- [ ] `npm run build` · `npm run lint` · `npm run format:check` · `npm run test` en verde (Elias).
- [ ] `npm run test:rules` corre (aunque sea con una prueba de "todo cerrado").
- [ ] Commit `chore(fase-0): esqueleto FSD, herramientas y docs` en `develop`.
- [ ] Queda abierto y es del titular: desplegar las reglas cerradas si las de prueba ya estaban
      publicadas; confirmar el project id.
