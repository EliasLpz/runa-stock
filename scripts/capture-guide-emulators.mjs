/**
 * Capturas de la guía contra los emuladores (mismo arreglo que `scripts/e2e-emulators.mjs`):
 * levanta Auth, Firestore y Storage, siembra el perfil `presentacion`, arranca `next dev` en el 3100 con
 * esas variables y corre `scripts/capture-guide-screenshots.ts`. No toca el proyecto real ni
 * necesita `.env.local`. Requiere JDK 21+.
 *
 * Argumentos extra son nombres de capturas: `npm run capture:guide:emulators -- inicio tienda`.
 */
import { spawn, spawnSync } from "node:child_process";

const PORT = 3100;
const env = {
  ...process.env,
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: "demo-runa-stock",
  NEXT_PUBLIC_FIREBASE_API_KEY: "demo-key",
  NEXT_PUBLIC_FIREBASE_APP_ID: "1:1:web:1",
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "localhost",
  NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: "demo-runa-stock.appspot.com",
  NEXT_PUBLIC_USE_FIREBASE_EMULATORS: "true",
  NEXT_PUBLIC_ENABLE_APP_CHECK: "false",
  NEXT_PUBLIC_APP_URL: `http://localhost:${PORT}`,
  FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080",
  FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099",
  FIREBASE_STORAGE_EMULATOR_HOST: "127.0.0.1:9199",
  FIREBASE_CLIENT_EMAIL: "",
  FIREBASE_PRIVATE_KEY: "",
  SEED_PASSWORD: process.env.SEED_PASSWORD || "emuladores-demo",
};

const isWindows = process.platform === "win32";

// Modo interno: ya dentro de `emulators:exec`. Siembra, levanta next dev, captura y lo apaga.
if (process.argv[2] === "--inside") {
  const seed = spawnSync("npm", ["run", "seed:presentacion"], {
    stdio: "inherit",
    env,
    shell: isWindows,
  });
  if (seed.status !== 0) process.exit(seed.status ?? 1);

  const dev = spawn("npx", ["next", "dev", "-p", String(PORT)], {
    stdio: "inherit",
    env,
    shell: isWindows,
    detached: !isWindows,
  });
  const stopDev = () => {
    try {
      if (isWindows) spawnSync("taskkill", ["/pid", String(dev.pid), "/T", "/F"]);
      else process.kill(-dev.pid, "SIGTERM");
    } catch {
      // Ya terminó.
    }
  };

  let ready = false;
  for (let attempt = 0; attempt < 120 && !ready; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    ready = await fetch(`http://localhost:${PORT}/login`)
      .then((response) => response.ok)
      .catch(() => false);
  }
  if (!ready) {
    stopDev();
    console.error(`next dev no respondió en el puerto ${PORT}.`);
    process.exit(1);
  }

  const capture = spawnSync(
    "npx",
    ["tsx", "scripts/capture-guide-screenshots.ts", ...process.argv.slice(3)],
    { stdio: "inherit", env, shell: isWindows },
  );
  stopDev();
  process.exit(capture.status ?? 1);
}

const extra = process.argv
  .slice(2)
  .map((arg) => JSON.stringify(arg))
  .join(" ");
const result = spawnSync(
  "npx",
  [
    "firebase",
    "emulators:exec",
    "--only",
    "auth,firestore,storage",
    "--project",
    "demo-runa-stock",
    `node scripts/capture-guide-emulators.mjs --inside ${extra}`.trim(),
  ],
  { stdio: "inherit", env, shell: isWindows },
);
process.exit(result.status ?? 1);
