import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettierConfig from "eslint-config-prettier";

/**
 * Feature-Sliced Design (CLAUDE.md §2, `.skills/fsd-architecture.md`): las importaciones sólo van
 * de arriba hacia abajo — `app → widgets → features → entities → shared`. Cada capa prohíbe
 * importar de las que tiene encima. Se hace con `no-restricted-imports` (ESLint base) para no
 * sumar dependencias.
 */
const LAYERS = ["shared", "entities", "features", "widgets", "app"];

/** Regla FIX-2018 (Runa Forge): un Server Component o ruta de servidor nunca lee Firestore con el
 * SDK de cliente — en enforce de App Check esa lectura llega sin token y se rechaza. Los archivos
 * de servidor usan el Admin SDK (`@/shared/api/firebase-admin`). */
const SERVER_FILES = ["**/server.ts", "**/server/**/*.ts", "**/route.ts"];
const CLIENT_SDK_IN_SERVER = {
  group: ["@/shared/api/firebase", "@/shared/api/firebase/*"],
  message: "FIX-2018: en servidor usa `@/shared/api/firebase-admin`, no el SDK de cliente.",
};

function upperLayerPatterns(layer) {
  return LAYERS.slice(LAYERS.indexOf(layer) + 1).map((name) => ({
    group: [`@/${name}`, `@/${name}/*`],
    message: `FSD: \`${layer}\` no puede importar de \`${name}\` (capa superior).`,
  }));
}

/** Dos bloques por capa porque `no-restricted-imports` no fusiona opciones entre bloques: el
 * segundo (archivos de servidor) repite las capas prohibidas y suma la regla FIX-2018. */
function layerConfigs(layer) {
  const patterns = upperLayerPatterns(layer);
  const configs = [];
  if (patterns.length > 0) {
    configs.push({
      files: [`src/${layer}/**/*.{ts,tsx}`],
      rules: { "no-restricted-imports": ["error", { patterns }] },
    });
  }
  configs.push({
    files: SERVER_FILES.map((glob) => `src/${layer}/${glob}`),
    rules: {
      "no-restricted-imports": ["error", { patterns: [...patterns, CLIENT_SDK_IN_SERVER] }],
    },
  });
  return configs;
}

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  prettierConfig,
  ...LAYERS.flatMap(layerConfigs),
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "playwright-report/**",
    "test-results/**",
  ]),
]);

export default eslintConfig;
