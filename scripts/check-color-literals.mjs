#!/usr/bin/env node
/**
 * Guardia de tokens de color (heredada de Runa Forge, Fase 60.13): falla si aparece un literal
 * `zinc-*`/`slate-*` fuera de las rutas de marca. Las pantallas de bodega y de tienda se pintan con
 * tokens (`bg-background`, `text-foreground`, `border-border`...) porque cada bodega elige su
 * esquema y sus colores (Fase 13); un literal ahí rompe el theming en silencio.
 *
 * Uso: `node scripts/check-color-literals.mjs` (integrado en `npm run lint`).
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const SRC = path.join(ROOT, "src");

/** Marca Runa Stock: superficies que no son de ninguna bodega y pueden llevar literales. Rutas
 * relativas a `src/`. Agregar una ruta aquí es una decisión de diseño, no un atajo. */
const EXCLUDED_PREFIXES = ["app/page.tsx", "app/login/", "app/legal/"];

const COLOR_LITERAL =
  /\b(?:bg|text|border|from|to|via|ring|outline|fill|stroke)-(?:zinc|slate)-\d{2,3}(?:\/\d{1,3})?\b/;

function isExcluded(relativePath) {
  const normalized = relativePath.replace(/\\/g, "/");
  return EXCLUDED_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

function walk(dir, files = []) {
  for (const entry of readdirSync(dir)) {
    const fullPath = path.join(dir, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      walk(fullPath, files);
    } else if (entry.endsWith(".tsx")) {
      files.push(fullPath);
    }
  }
  return files;
}

const violations = [];

for (const filePath of walk(SRC)) {
  const relativePath = path.relative(SRC, filePath);
  if (isExcluded(relativePath)) continue;

  const lines = readFileSync(filePath, "utf8").split("\n");
  lines.forEach((line, index) => {
    if (COLOR_LITERAL.test(line)) {
      violations.push(`  ${path.join("src", relativePath)}:${index + 1}: ${line.trim()}`);
    }
  });
}

if (violations.length > 0) {
  console.error(
    `\n✖ ${violations.length} literal(es) zinc-*/slate-* fuera de las rutas de marca excluidas :\n`,
  );
  console.error(violations.join("\n"));
  console.error(
    "\nUsa el token equivalente (bg-background, bg-card, bg-muted, text-foreground, text-muted-foreground, border-border) " +
      "— ver DESIGN_SYSTEM.md. Si la ruta es marca Runa Stock fija, añádela a EXCLUDED_PREFIXES en " +
      "scripts/check-color-literals.mjs.\n",
  );
  process.exit(1);
}

console.log("✓ Sin literales zinc-*/slate-* fuera de las rutas de marca excluidas.");
