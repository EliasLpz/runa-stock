import { expect, test } from "@playwright/test";
import { asUser, E2E, PASSWORD } from "./fixtures";

/**
 * Fase 18 · cobro al pedir con envío, de punta a punta con el proveedor simulado (D-18.6): el
 * cliente pide con envío en la tienda del punto, paga en la caja simulada y regresa a su pedido
 * pagado; el punto lo ve en su tablero con la venta ligada y anota la guía. Requiere
 * `npm run seed:e2e` y la bandera de cobro en línea en "Sólo piloto" (los emuladores la siembran);
 * sin ella, se salta.
 */
test.skip(!PASSWORD, "Falta SEED_PASSWORD");

const STORE = `/${E2E.slug}/p/${E2E.branchId}`;

test("pedido con envío → pago simulado → venta ligada y guía", async ({ browser }) => {
  test.setTimeout(120_000);
  const customer = `Cliente en línea ${Date.now() % 100_000}`;

  // 1. El cliente arma su pedido en la tienda del punto, con envío.
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(STORE);
  await visitor
    .getByRole("listitem")
    .filter({ hasText: E2E.funda })
    .getByRole("button", { name: "Agregar" })
    .click();
  await visitor.getByRole("button", { name: "Ver pedido" }).click();
  const pay = visitor.getByRole("button", { name: /^Pagar/ });
  test.skip(
    !(await pay.isVisible().catch(() => false)),
    "La tienda del punto no cobra al pedir (bandera de cobro en línea apagada)",
  );
  await visitor.getByLabel("Tu nombre").fill(customer);
  await visitor.getByLabel("Teléfono (WhatsApp)").fill("5512345678");
  await visitor.getByRole("button", { name: "Envío" }).click();
  await visitor.getByLabel("Quién recibe").fill(customer);
  await visitor.getByLabel("Teléfono de quien recibe").fill("5512345678");
  await visitor.getByLabel("Calle y número").fill("Av. Juárez 10");
  await visitor.getByLabel("Colonia").fill("Centro");
  await visitor.getByLabel("Código postal").fill("06000");
  await visitor.getByLabel("Ciudad o municipio").fill("Cuauhtémoc");
  await visitor.getByLabel("Estado").fill("CDMX");
  // $150 de la funda + $99 del envío, calculado por la tienda (el servidor lo vuelve a calcular).
  await expect(pay).toContainText("$249.00");
  await pay.click();

  // 2. La caja simulada (en vez de Mercado Pago) aprueba el pago y regresa al seguimiento.
  // En `next dev` la primera vez compila la ruta del pedido y la caja: se le da tiempo.
  await expect(visitor.getByRole("heading", { name: "Pago simulado" })).toBeVisible({
    timeout: 30_000,
  });
  await visitor.getByRole("button", { name: "Pagar (aprobado)" }).click();
  await expect(visitor).toHaveURL(new RegExp(`/${E2E.slug}/pedido/`));
  await expect(visitor.getByText("Pagado").first()).toBeVisible({ timeout: 30_000 });

  // 3. El punto lo ve en su tablero con la venta ya ligada y anota la paquetería y guía.
  const branch = await asUser(browser, E2E.branchUser);
  await branch.goto(`/${E2E.slug}/tickets`);
  const card = branch.getByRole("button").filter({ hasText: customer });
  await expect(card.getByRole("link", { name: "Ver venta" })).toBeVisible();
  await card.getByLabel("Paquetería y guía").fill("Estafeta 123456");
  await card.getByRole("button", { name: "Guardar guía" }).click();
  await expect(branch.getByText("Guía guardada")).toBeVisible();
});
