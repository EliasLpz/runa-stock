import { expect, type Browser, type Page } from "@playwright/test";

/**
 * Lo que siembra `npm run seed:e2e` (`scripts/seed/profiles.ts`, perfil `e2e`). Si cambia allá,
 * cambia aquí. La contraseña es `SEED_PASSWORD` de `.env.local`.
 */
export const E2E = {
  slug: "seed-e2e",
  owner: "seed-e2e@example.com",
  branchUser: "seed-e2e-punto@example.com",
  branchId: "punto-e2e",
  branchName: "Punto E2E",
  cable: "Cable E2E",
  funda: "Funda E2E",
  storeTitle: "Tienda E2E",
  customer: "Cliente Frecuente E2E",
};

export const PASSWORD = process.env.SEED_PASSWORD ?? "";

export async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Correo").first().fill(email);
  await page.getByLabel("Contraseña", { exact: true }).first().fill(PASSWORD);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await expect(page).toHaveURL(new RegExp(`/${E2E.slug}/`), { timeout: 30_000 });
}

/** Cada actor en su propio contexto (su sesión, su ubicación activa). */
export async function asUser(browser: Browser, email: string): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await login(page, email);
  return page;
}
