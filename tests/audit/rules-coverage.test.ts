// @vitest-environment node
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Auditoría de reglas (Fase 16): cada colección que la app lee o escribe tiene su `match`
 * explícito en `firestore.rules` (aunque sea `if false`) y aparece en alguna prueba de
 * `tests/firestore-rules`. Así una colección nueva no queda abierta ni cerrada "por accidente"
 * sólo por caer en el comodín del final.
 */
const ROOT = path.resolve(__dirname, "../..");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [full] : [];
  });
}

const PATTERNS = [
  /\.collection\("([a-zA-Z]+)"\)/g,
  /collection\(firestore, "([a-zA-Z]+)"/g,
  /"workspaces", [a-zA-Z]+, "([a-zA-Z]+)"/g,
  /createWorkspaceSubcollectionApi<[^>]*>\("([a-zA-Z]+)"/g,
  /doc\(firestore, "([a-zA-Z]+)"/g,
];

function usedCollections(): string[] {
  const names = new Set<string>();
  for (const file of sourceFiles(path.join(ROOT, "src"))) {
    const text = readFileSync(file, "utf8");
    for (const pattern of PATTERNS) {
      for (const match of text.matchAll(pattern)) names.add(match[1]);
    }
  }
  return [...names].sort();
}

describe("auditoría de firestore.rules", () => {
  const rules = readFileSync(path.join(ROOT, "firestore.rules"), "utf8");
  const testsDir = path.join(ROOT, "tests/firestore-rules");
  const tests = readdirSync(testsDir)
    .map((name) => readFileSync(path.join(testsDir, name), "utf8"))
    .join("\n");
  const collections = usedCollections();

  it("encuentra las colecciones de la app", () => {
    expect(collections).toEqual(expect.arrayContaining(["workspaces", "sales", "branchRequests"]));
  });

  it.each(collections)("%s tiene su match explícito", (name) => {
    expect(rules).toMatch(new RegExp(`match /${name}/`));
  });

  it.each(collections)("%s aparece en las pruebas de reglas", (name) => {
    expect(tests).toContain(name);
  });

  it("todo lo demás cae en el comodín cerrado", () => {
    expect(rules).toMatch(/match \/\{document=\*\*\} \{\s*allow read, write: if false;/);
  });
});
