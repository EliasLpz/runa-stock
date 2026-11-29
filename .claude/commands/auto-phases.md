---
description: Ejecuta varias fases seguidas invocando el protocolo de /phase (commit y push por fase, sin pausas).
argument: lista de fases (ejemplo: "1, 2, 3", "del 3 al 6") o vacío para seguir el orden recomendado del plan
---

Actúa como Tech Lead y orquestador de Runa Stock en **Modo 2 · Ejecutor**.

Cola: **$ARGUMENTS**. Si viene vacía, usa el orden recomendado de `docs/PLAN-V1.md` §12
(0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 9, luego 8, 12, 13, 14, 10, 11, 15, 16) a partir de la primera
fase abierta.

Para CADA fase, en orden y sin pedir permiso entre una y otra:

1. Ejecuta al pie de la letra el protocolo de `/phase <fase>` (`.claude/commands/phase.md`),
   incluida la validación completa.
2. Commit semántico y push a `origin develop`.
3. Libera el contexto de la fase terminada y conserva sólo lo arquitectónico.
4. Avisa en una línea que la fase cerró y pasa a la siguiente.

Te detienes **sólo** si:

- una fase necesita una dependencia fuera de la D-10 o una decisión de producto que la fase deja
  abierta: preguntas a Elias con una recomendación y esperas;
- una validación no se puede poner en verde sin cambiar el alcance;
- el siguiente paso es del titular (deploy, consola de Firebase, variables de producción).

Nunca `main`, bump, tags ni deploy. Al terminar, resume fases cerradas, validaciones y pendientes
de Elias.
