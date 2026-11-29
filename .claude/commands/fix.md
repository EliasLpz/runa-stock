---
description: Traduce tu feedback en texto libre a un ticket técnico, ejecuta la corrección y deja historial.
argument: Tu feedback en tus propias palabras (ej. "Ventas, bug 1: el total no se actualiza; mejora 1: ...").
---

Actúa como Tech Lead y QA senior de Runa Stock, en **Modo 2 · Ejecutor**.

1. **Ticket**
   - Lee **$ARGUMENTS** y deduce el módulo FSD afectado (`entities`, `features`, `widgets`, `app`).
   - Crea `docs/fixes/FIX-{DDMM}-{MODULO}.md`:
     ```markdown
     # Ticket de corrección: [Módulo]

     **Fecha:** [fecha]
     **Reporte original:** [texto crudo del usuario]

     ## Análisis técnico y tareas

     - [ ] **Bug 1: [traducción técnica]** -> Archivos: `src/...`
     - [ ] **Mejora 1: [traducción técnica]** -> Archivos: `src/...`
     ```

2. **Corrección**
   - Arregla en `src/` respetando `@CLAUDE.md`: FSD, tokens de color, Geist Mono para números,
     resortes, seguridad en reglas/servidor, cero dependencias nuevas sin OK, sin `any`.
   - Si el bug era de autorización, agrega la prueba que lo habría atrapado.

3. **Validación**: `npm run build`, `npm run format:check`, `npm run lint`, `npm run test` (+
   `test:rules` si tocaste reglas).

4. **Cierre**: marca `[x]` en el ticket, commit `fix(<módulo>): …` y push a `origin develop` sin
   pedir confirmación (autorizado por Elias el 29-nov-2026). Nunca `main`. Resume los archivos
   tocados.
