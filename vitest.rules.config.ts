import { defineConfig } from "vitest/config";

/**
 * Configuración separada de las pruebas de reglas (patrón de Runa Forge, Fase 60.9): corren en
 * Node contra los emuladores de Firestore (8080) y Storage (9199), no en jsdom. Se ejecutan con
 * `npm run test:rules` (requiere JDK 21+ en PATH), nunca con `npm run test`: la suite normal no
 * debe depender de tener un emulador levantado.
 */
export default defineConfig({
  test: {
    environment: "node",
    globals: true,
    include: ["tests/firestore-rules/**/*.test.ts", "tests/storage-rules/**/*.test.ts"],
    hookTimeout: 20_000,
    testTimeout: 20_000,
    // Los archivos comparten UN único emulador por servicio (mismo `projectId`, ver
    // `helpers.ts`). Con paralelismo de archivos (el default de Vitest), el `clearFirestore()`
    // del `afterEach` de un archivo podía borrar los datos que otro archivo, corriendo al mismo
    // tiempo en otro worker, acababa de sembrar (condición de carrera real vista en Runa Forge). Cada archivo SÍ corre sus pruebas en serie por
    // dentro (comportamiento normal de Vitest); esto sólo serializa entre archivos.
    fileParallelism: false,
  },
});
