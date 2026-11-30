import { defineConfig, devices } from "@playwright/test";

// `playwright test` no carga `.env.local` como `next dev`; `webServer` hereda este mismo
// `process.env`, así que basta cargarlo aquí. Silencioso si el archivo no existe.
try {
  process.loadEnvFile(".env.local");
} catch {
  // Sin .env.local: los specs que no lo necesiten siguen funcionando.
}

/**
 * Un solo worker, a propósito (patrón de Runa Forge): los specs de punta a punta corren contra el
 * proyecto real de Firebase y comparten cuentas sembradas por `npm run seed:e2e` (Fase 16). En
 * paralelo, el rojo que sale es el de la carrera, no el de un defecto.
 *
 * `npm run test:e2e:emulators` corre lo mismo contra los emuladores (sin tocar el proyecto real),
 * en el puerto 3100 para no reusar un `npm run dev` abierto contra el proyecto real.
 */
const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
const PORT = new URL(BASE_URL).port || "3000";

export default defineConfig({
  testDir: "./e2e",
  timeout: 30_000,
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: "list",
  use: {
    baseURL: BASE_URL,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: `npm run dev -- -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
