import { expect, test } from "@playwright/test";

/** Humo de la Fase 0: la app arranca, pinta la marca y manda las cabeceras de seguridad. */
test("la portada muestra la marca y la versión", async ({ page }) => {
  const response = await page.goto("/");
  await expect(page.getByRole("heading", { name: "Runa Stock" })).toBeVisible();
  await expect(page.getByText(/^v\d+\.\d+$/)).toBeVisible();
  expect(response?.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
});
