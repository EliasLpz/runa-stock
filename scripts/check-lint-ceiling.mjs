#!/usr/bin/env node
/**
 * Techo de warnings de ESLint (heredado de Runa Forge, Fase 60.19). Runa Stock nace con el techo
 * en **0** (D-0.3): cualquier warning nuevo rompe `npm run lint`. Un warning no bloquea nada por sí
 * mismo, pero entre 0 y 1 nadie nota la diferencia y así es como una regla que alguien sí quiso
 * activar se apaga sola.
 *
 * Corre ESLint una sola vez vía API de Node: imprime el resultado con el formateador de siempre y
 * lo cuenta. Sustituye a la invocación directa del binario en `npm run lint`; no es un segundo pase.
 *
 * Subir `CEILING` sólo con una justificación escrita aquí mismo y en el commit.
 */
import { ESLint } from "eslint";

const CEILING = 0;

const eslint = new ESLint();
const results = await eslint.lintFiles(["."]);

const formatter = await eslint.loadFormatter("stylish");
const output = await formatter.format(results);
if (output.trim()) process.stdout.write(output);

const errors = results.reduce((total, result) => total + result.errorCount, 0);
const warnings = results.reduce((total, result) => total + result.warningCount, 0);

if (errors > 0) {
  console.error(`✗ ${errors} error(es) de ESLint. No se commitea con errores.`);
  process.exit(1);
}

if (warnings > CEILING) {
  console.error(
    `✗ ${warnings} warnings de ESLint, por encima del techo de ${CEILING} ` +
      `(+${warnings - CEILING}). Corrige los nuevos o justifica el cambio de techo en ` +
      `scripts/check-lint-ceiling.mjs.`,
  );
  process.exit(1);
}

if (warnings < CEILING) {
  console.log(
    `✓ ${warnings} warnings, ${CEILING - warnings} por debajo del techo. ` +
      `Baja CEILING a ${warnings} en scripts/check-lint-ceiling.mjs en este mismo commit.`,
  );
} else {
  console.log(`✓ ${warnings} warnings de ESLint, en el techo de ${CEILING}. Sin errores.`);
}
