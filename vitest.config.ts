import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    // `tests/server-routes`: las reglas se prueban contra el emulador en `tests/firestore-rules`,
    // pero el Admin SDK las ignora por diseño, así que la autorización de las rutas `/api/*` sólo
    // existe en su código. Vive aquí y no en `vitest.rules.config.ts` porque NO necesita emulador
    // y tiene que correr en cada fase.
    include: [
      "src/**/*.test.{ts,tsx}",
      "tests/server-routes/**/*.test.ts",
      "tests/audit/**/*.test.ts",
    ],
    setupFiles: ["./vitest.setup.ts"],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      // Vitest no distingue compilaciones de servidor/cliente como Next.js; sin este alias,
      // cualquier módulo con `import "server-only"` lanza en pruebas (ver el stub para más
      // contexto).
      "server-only": path.resolve(__dirname, "./vitest.server-only-stub.ts"),
    },
  },
});
