# Fase N · [Nombre]

> Estado: abierta · Depende de: Fase X · Rama: `develop` · Plan: `docs/PLAN-V1.md`

## Por qué

Propósito de negocio y técnico en 3–5 líneas. Qué pregunta de Charly contesta.

## Decisiones de la fase

- **D-N.1** Decisión + por qué. (Las decisiones se escriben aquí, no en el chat.)

## Fuera de alcance

- Lo que se deja fuera a propósito y en qué fase vive.

## Tareas atómicas

### 1. Datos, reglas y servidor

- [ ] …

### 2. Entidades y features (FSD)

- [ ] …

### 3. UI

- [ ] Tokens de `DESIGN_SYSTEM.md`; cero literales `zinc-*`/`slate-*`; números en Geist Mono; animaciones con spring.
- [ ] Confirmación en toda acción destructiva; archivar en vez de borrar.

### 4. Pruebas

- [ ] Unitarias (`npm run test`).
- [ ] `tests/server-routes/` para cada ruta `/api` nueva (incluye cross-tenant).
- [ ] `npm run test:rules` si cambia `firestore.rules` o `storage.rules`.

### 5. Cierre

- [ ] `npm run build` · `npm run lint` (techo 0) · `npm run format:check` · `npm run test` — los corre Elias.
- [ ] `ARCHITECTURE.md` y `CLAUDE.md` al día con lo que cambió.
- [ ] `.env.example` + consola de App Hosting si hay variable nueva (mismo commit).
- [ ] Commit semántico en `develop` (`feat(fase-N): …`). Sin bump, sin deploy.
- [ ] Queda abierto y es del titular: …
