---
description: Ejecuta una fase completa en Modo 2 (Lógica -> UI -> Validación -> Commit y push a develop)
argument: número o nombre del archivo de la fase (ejemplo: 3 o PHASE-3-CATALOGO)
---

Actúa como Tech Lead y desarrollador fullstack senior de Runa Stock, en **Modo 2 · Ejecutor**.

Ejecuta de punta a punta la fase **$ARGUMENTS** con este protocolo:

1. **Contexto**
   - Lee `@CLAUDE.md`, `@docs/PLAN-V1.md`, `@ARCHITECTURE.md`, `@DESIGN_SYSTEM.md`, `@PRD.md` y el
     archivo de `@docs/phases/` que coincida con `$ARGUMENTS`.
   - Confirma que las fases de las que depende están cerradas. Revisa las tareas `[ ]`.
   - Antes de tocar layouts, `proxy.ts`, rutas `/api` o config, lee la guía de
     `node_modules/next/dist/docs/` que aplique (Next 16.4).

2. **Desarrollo**
   - Implementa en `src/` respetando FSD (ESLint lo vigila) y la regla FIX-2018.
   - La seguridad va en `firestore.rules` / `storage.rules` / rutas `/api`, nunca sólo en UI. Toda
     regla nueva lleva su prueba en `tests/firestore-rules` o `tests/storage-rules`; toda ruta
     `/api` su prueba de autorización en `tests/server-routes`.
   - Cero dependencias fuera de la D-10. Si la fase necesita otra, **detente y pide el OK** con
     nombre y versión.
   - TypeScript estricto, sin `any`. Variables nuevas al mismo commit en `.env.example`;
     nunca en `apphosting.yaml`, que no lleva variables (Elias las carga en la consola de App Hosting).
   - Marca con `[x]` (y fecha) cada tarea cumplida en el archivo de la fase.

3. **UI**
   - Tokens de `@DESIGN_SYSTEM.md` (nunca `zinc-*`/`slate-*`), Geist Mono para números, resortes en
     animaciones, confirmación antes de destruir, móvil primero. Aplica `@.skills/ui-ux-pro-max.md`.

4. **Validación** (cero errores, sin saltarse ninguna)
   - `npm run build`
   - `npm run format` y luego `npm run format:check`
   - `npm run lint` (techo 0)
   - `npm run test`
   - `npm run test:rules` si cambiaron reglas
   - Si algo no se puede correr en el entorno (emulador, credenciales), dilo en el resumen.

5. **Cierre**
   - Commit semántico en `develop`: `feat(fase-N): …` (o `fix`/`chore`), con las versiones exactas
     si se instaló algo. Push a `origin develop` **sin pedir confirmación** (autorizado por Elias el
     29-nov-2026).
   - Nunca `main`, bump, tags ni deploy.
   - Resume qué se construyó, qué validaciones pasaron y lo que queda del titular (deploy de
     reglas, consola, variables).
