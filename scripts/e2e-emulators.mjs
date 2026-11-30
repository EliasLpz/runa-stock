/**
 * e2e contra los emuladores de Firebase (Fase 16): levanta Auth, Firestore y Storage con
 * `firebase emulators:exec`, siembra el perfil `e2e` ahí y corre Playwright con un `next dev`
 * propio en el puerto 3100. No toca el proyecto real ni necesita `.env.local`: todo apunta a
 * `demo-runa-stock`, que sólo existe en los emuladores. Requiere JDK 21+ (como `test:rules`).
 *
 * Argumentos extra se pasan a Playwright: `npm run test:e2e:emulators -- e2e/ticket-venta.spec.ts`.
 */
import { spawnSync } from "node:child_process";

const env = {
  ...process.env,
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: "demo-runa-stock",
  NEXT_PUBLIC_FIREBASE_API_KEY: "demo-key",
  NEXT_PUBLIC_FIREBASE_APP_ID: "1:1:web:1",
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "localhost",
  NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: "demo-runa-stock.appspot.com",
  NEXT_PUBLIC_USE_FIREBASE_EMULATORS: "true",
  NEXT_PUBLIC_ENABLE_APP_CHECK: "false",
  NEXT_PUBLIC_APP_URL: "http://localhost:3100",
  FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080",
  FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099",
  FIREBASE_STORAGE_EMULATOR_HOST: "127.0.0.1:9199",
  // Las llaves de Admin de `.env.local` no aplican aquí: sin ellas el Admin SDK usa los emuladores.
  FIREBASE_CLIENT_EMAIL: "",
  FIREBASE_PRIVATE_KEY: "",
  SEED_PASSWORD: process.env.SEED_PASSWORD || "emuladores-e2e",
  // Sin servidor reusado: el de 3100 nace con estas variables.
  CI: "1",
};

const extra = process.argv
  .slice(2)
  .map((arg) => JSON.stringify(arg))
  .join(" ");
const inner = `npm run seed:e2e && npx playwright test ${extra}`.trim();
const result = spawnSync(
  "npx",
  [
    "firebase",
    "emulators:exec",
    "--only",
    "auth,firestore,storage",
    "--project",
    "demo-runa-stock",
    inner,
  ],
  { stdio: "inherit", env, shell: process.platform === "win32" },
);
process.exit(result.status ?? 1);
