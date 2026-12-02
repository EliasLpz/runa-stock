import { expect, test } from "@playwright/test";
import { asUser, E2E, PASSWORD } from "./fixtures";

/**
 * Fase 16 · un cliente pide en la tienda pública sin cuenta y la bodega lo entrega y lo vende
 * ligado al ticket (D-12.3). Usa la tienda de la principal y las fundas que siembra `seed:e2e`.
 */
test.skip(!PASSWORD, "Falta SEED_PASSWORD");

test("ticket de la tienda → entregado → venta ligada", async ({ browser }) => {
  test.setTimeout(120_000);
  const customer = `Cliente E2E ${Date.now() % 100_000}`;

  // 1. El cliente arma su pedido en la tienda pública, sin cuenta.
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(`/${E2E.slug}`);
  await expect(visitor.getByText(E2E.storeTitle).first()).toBeVisible();
  await visitor
    .getByRole("listitem")
    .filter({ hasText: E2E.funda })
    .getByRole("button", { name: "Agregar" })
    .click();
  await visitor.getByRole("button", { name: "Ver pedido" }).click();
  await visitor.getByLabel("Tu nombre").fill(customer);
  await visitor.getByLabel("Teléfono (WhatsApp)").fill("5512345678");
  await visitor.getByRole("button", { name: /Mandar pedido/ }).click();
  await expect(visitor).toHaveURL(new RegExp(`/${E2E.slug}/pedido/`));

  // 2. La bodega lo ve en el tablero, lo entrega y registra la venta desde el ticket.
  const owner = await asUser(browser, E2E.owner);
  await owner.goto(`/${E2E.slug}/tickets`);
  // La tarjeta es arrastrable (dnd-kit le pone rol de botón).
  const card = owner.getByRole("button").filter({ hasText: customer });
  await card.getByRole("combobox", { name: /^Mover/ }).click();
  await owner.getByRole("option", { name: "Entregado" }).click();
  // Un solo camino (30-nov-2026): se entrega sólo con su venta; "Vender y entregar" la registra.
  await owner.getByRole("button", { name: "Vender y entregar" }).click();
  await expect(owner).toHaveURL(/\/ventas\/nueva\?ticket=/);
  // "Cargar" espera a tener las existencias de aquí (se habilita al llegar).
  await owner.getByRole("button", { name: "Cargar sus productos" }).click();
  await expect(owner.getByLabel(`Piezas de ${E2E.funda}`)).toHaveValue("1");
  await owner.getByLabel("Cliente").click();
  await owner.getByRole("option", { name: E2E.customer }).click();
  await owner.getByRole("button", { name: "Registrar venta" }).click();
  await expect(owner).toHaveURL(new RegExp(`/${E2E.slug}/ventas/(?!nueva)`));

  await owner.goto(`/${E2E.slug}/tickets`);
  await expect(card.getByRole("link", { name: "Ver venta" })).toBeVisible();
});
