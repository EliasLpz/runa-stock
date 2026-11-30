/**
 * Capturas de pantalla para la landing y la guía (`/guia`), patrón de Runa Forge (Fase 17 de allá).
 *
 * Navega la bodega de presentación (`npm run seed:presentacion`: ~140 productos, dos meses de
 * historia y cotizaciones en todos sus estados, Ajustes 9) y guarda cada pantalla en
 * `public/assets/guide/{nombre}.png`. Las pantallas que no existen todavía se ven en la landing y en
 * la guía como "captura pendiente" (`AppScreenshot`), nunca como imagen rota.
 *
 * Dos formas de correrlo:
 *
 *   npm run capture:guide:emulators   (recomendado: levanta emuladores, siembra la presentación, levanta
 *                                       `next dev` en el 3100 y captura; no toca el proyecto real)
 *   npm run capture:guide             (contra un `npm run dev` ya abierto y la presentación ya
 *                                       sembrada en el proyecto de `.env.local`)
 *
 * Variables: `SEED_PASSWORD` (la de las cuentas sembradas), `GUIDE_DEMO_EMAIL` (por omisión
 * `seed-presentacion@example.com`), `GUIDE_DEMO_SLUG` (por omisión `seed-presentacion`) y
 * `NEXT_PUBLIC_APP_URL`.
 *
 * Se puede regenerar un subconjunto pasando los nombres: `npm run capture:guide -- inicio tienda`.
 * Un nombre que no existe aborta la corrida: un dedazo no debe terminar en "listo" sin capturar.
 *
 * Todo en esquema oscuro, como la landing.
 */
import { chromium, type Page } from "@playwright/test";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
const OUTPUT_DIR = join(process.cwd(), "public", "assets", "guide");
const DEMO_EMAIL = process.env.GUIDE_DEMO_EMAIL || "seed-presentacion@example.com";
const DEMO_SLUG = process.env.GUIDE_DEMO_SLUG || "seed-presentacion";
const PASSWORD = process.env.SEED_PASSWORD ?? "";

const DESKTOP = { width: 1440, height: 900 };

type Shot = {
  name: string;
  path: string;
  /** Espera a este selector antes de disparar: sin él se capturaba el esqueleto de carga. */
  waitForSelector: string;
  /** Clic antes de disparar (pestaña, botón o enlace). */
  clickSelector?: string;
  /** Si el clic navega o abre algo, espera esto después. */
  afterClickSelector?: string;
  viewport?: { width: number; height: number };
};

/** Todas las rutas privadas comparten el encabezado con el nombre de la bodega. */
const PANEL = "text=Bodega Muestra";
/** Una tabla ya cargada: el esqueleto no trae importes. Con ~140 productos paginados, esperar a un
 * producto por nombre depende del orden de la tabla. */
const LOADED_ROWS = "tbody >> text=/\\$\\d/";

const PUBLIC_SHOTS: Shot[] = [
  { name: "landing-hero", path: "/", waitForSelector: "h1" },
  { name: "tienda", path: `/${DEMO_SLUG}`, waitForSelector: "text=Agregar" },
];

const PRIVATE_SHOTS: Shot[] = [
  { name: "inicio", path: `/${DEMO_SLUG}/inicio`, waitForSelector: PANEL },
  { name: "catalogo", path: `/${DEMO_SLUG}/catalogo`, waitForSelector: LOADED_ROWS },
  {
    name: "compra-lote",
    path: `/${DEMO_SLUG}/compras`,
    waitForSelector: "text=Saldos y Lotes",
    clickSelector: 'tr:has-text("Saldos y Lotes") a',
    afterClickSelector: "text=Lote surtido de accesorios",
  },
  { name: "inventario", path: `/${DEMO_SLUG}/inventario`, waitForSelector: "tbody >> text=Bueno" },
  { name: "asignaciones", path: `/${DEMO_SLUG}/asignaciones`, waitForSelector: "text=Punto Plaza" },
  { name: "existencias", path: `/${DEMO_SLUG}/existencias`, waitForSelector: LOADED_ROWS },
  {
    name: "venta-rapida",
    path: `/${DEMO_SLUG}/inicio`,
    waitForSelector: PANEL,
    clickSelector: 'button[aria-label="Venta rápida"]',
    afterClickSelector: 'input[placeholder="Escanea código o serie"]',
  },
  { name: "cotizaciones", path: `/${DEMO_SLUG}/cotizaciones`, waitForSelector: "text=C-0001" },
  {
    name: "directorio",
    path: `/${DEMO_SLUG}/directorio`,
    waitForSelector: "text=Mayorista Centro",
  },
  { name: "cuentas", path: `/${DEMO_SLUG}/cuentas`, waitForSelector: "text=Punto Plaza" },
  {
    name: "rentabilidad",
    path: `/${DEMO_SLUG}/reportes`,
    waitForSelector: 'button[role="tab"]:has-text("Rentabilidad")',
    clickSelector: 'button[role="tab"]:has-text("Rentabilidad")',
    afterClickSelector: "text=Saldos y Lotes",
  },
  { name: "tickets", path: `/${DEMO_SLUG}/tickets`, waitForSelector: PANEL },
  { name: "marca", path: `/${DEMO_SLUG}/marca`, waitForSelector: PANEL },
];

const REQUESTED = new Set(process.argv.slice(2).filter((arg) => !arg.startsWith("-")));
const isRequested = (shot: Shot) => REQUESTED.size === 0 || REQUESTED.has(shot.name);

function fail(message: string): never {
  throw new Error(message);
}

async function capture(page: Page, shot: Shot): Promise<void> {
  await page.setViewportSize(shot.viewport ?? DESKTOP);
  // "networkidle" nunca se cumple contra `next dev` (el HMR deja un WebSocket abierto).
  await page.goto(`${BASE_URL}${shot.path}`, { waitUntil: "load" });
  await page
    .waitForSelector(shot.waitForSelector, { timeout: 30_000 })
    .catch(() =>
      fail(`${shot.name}: no apareció "${shot.waitForSelector}" en ${shot.path}; se aborta.`),
    );
  await page.waitForTimeout(1200);

  // El portón de términos taparía la app y la espera de arriba se cumpliría igual debajo.
  if (
    await page
      .getByText("Antes de continuar")
      .isVisible()
      .catch(() => false)
  ) {
    fail(`${shot.name}: el portón legal tapa la pantalla. Vuelve a sembrar con seed:presentacion.`);
  }

  if (shot.clickSelector) {
    await page.locator(shot.clickSelector).first().click();
    if (shot.afterClickSelector) {
      await page
        .waitForSelector(shot.afterClickSelector, { timeout: 30_000 })
        .catch(() => fail(`${shot.name}: no apareció "${shot.afterClickSelector}" tras el clic.`));
    }
    // Lo que entra lo hace con resorte: disparar de inmediato lo congela a medio camino.
    await page.waitForTimeout(1000);
  }

  // El botón de las herramientas de desarrollo de Next no es parte del producto.
  await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
  await page.screenshot({ path: join(OUTPUT_DIR, `${shot.name}.png`) });
  console.log(`  ✓ ${shot.name}.png`);
}

/** Que al otro lado del puerto esté esta app y no otro proyecto (pasó en Runa Forge). */
async function assertRunaStock(page: Page): Promise<void> {
  await page.goto(BASE_URL, { waitUntil: "load" });
  const title = await page.title();
  if (!title.includes("Runa Stock")) {
    fail(`${BASE_URL} responde "${title}", no Runa Stock. ¿Otro proyecto en el puerto?`);
  }
}

async function login(page: Page): Promise<void> {
  if (PASSWORD.length < 8) fail("Falta SEED_PASSWORD para entrar con la cuenta demo.");
  await page.goto(`${BASE_URL}/login`, { waitUntil: "load" });
  await page.getByLabel("Correo").first().fill(DEMO_EMAIL);
  await page.getByLabel("Contraseña", { exact: true }).first().fill(PASSWORD);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await page
    .waitForURL(new RegExp(`/${DEMO_SLUG}/`), { timeout: 60_000 })
    .catch(() => fail(`No se pudo entrar como ${DEMO_EMAIL}. ¿Sembraste con seed:presentacion?`));
  console.log(`  ✓ sesión de presentación como ${DEMO_EMAIL}`);
}

async function main() {
  const all = [...PUBLIC_SHOTS, ...PRIVATE_SHOTS];
  const unknown = [...REQUESTED].filter((name) => !all.some((shot) => shot.name === name));
  if (unknown.length > 0) {
    fail(`Captura desconocida: ${unknown.join(", ")}. Hay: ${all.map((s) => s.name).join(", ")}`);
  }
  if (!existsSync(OUTPUT_DIR)) mkdirSync(OUTPUT_DIR, { recursive: true });

  // `CHROMIUM_PATH` sólo para un Chromium ya instalado fuera de Playwright (contenedores de CI).
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const context = await browser.newContext({
    viewport: DESKTOP,
    colorScheme: "dark",
    locale: "es-MX",
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  await assertRunaStock(page);

  const publics = PUBLIC_SHOTS.filter(isRequested);
  const privates = PRIVATE_SHOTS.filter(isRequested);
  if (publics.length > 0) console.log(`Capturando pantallas públicas contra ${BASE_URL}...`);
  for (const shot of publics) await capture(page, shot);
  if (privates.length > 0) {
    await login(page);
    console.log("Capturando el panel de la bodega de presentación...");
    for (const shot of privates) await capture(page, shot);
  }

  await browser.close();
  console.log(`Listo. Capturas en ${OUTPUT_DIR}`);
}

main().catch((error: unknown) => {
  console.error("Falló la captura de pantallas:", error instanceof Error ? error.message : error);
  process.exit(1);
});
