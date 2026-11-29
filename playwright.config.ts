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
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 30_000,
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: "list",
  use: {
    baseURL: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
