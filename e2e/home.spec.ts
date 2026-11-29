import { expect, test } from "@playwright/test";

/** Humo de la Fase 0: la app arranca, pinta la marca y manda las cabeceras de seguridad. */
test("la portada muestra la marca y la versión", async ({ page }) => {
  const response = await page.goto("/");
  await expect(page.getByRole("link", { name: "RUNA STOCK" }).first()).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText(/^v\d+\.\d+ · /)).toBeVisible();
  expect(response?.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
});

/** La PWA es instalable: manifiesto con íconos de 192 y 512 y el worker publicado. */
test("manifiesto y service worker de la PWA", async ({ request }) => {
  const manifest = await request.get("/manifest.webmanifest");
  expect(manifest.ok()).toBe(true);
  const body = (await manifest.json()) as { name: string; icons: Array<{ sizes: string }> };
  expect(body.name).toBe("Runa Stock");
  expect(body.icons.map((icon) => icon.sizes)).toEqual(
    expect.arrayContaining(["192x192", "512x512"]),
  );
  for (const path of ["/sw.js", "/icons/icon-192.png", "/icons/icon-512.png", "/favicon.ico"]) {
    expect((await request.get(path)).ok(), path).toBe(true);
  }
});
