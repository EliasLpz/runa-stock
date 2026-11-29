import { expect, test } from "@playwright/test";
import { asUser, E2E, PASSWORD } from "./fixtures";

/**
 * Fase 16 · el ciclo completo de una pieza que va a un punto a crédito: la bodega recibe la
 * compra, la asigna, el punto la recibe y la vende, y la bodega cobra hasta dejar el saldo en
 * cero. Requiere `npm run seed:e2e` justo antes (la orden OC-0001 sin recibir).
 */
test.describe.configure({ mode: "serial" });
test.skip(!PASSWORD, "Falta SEED_PASSWORD");

test("recepción → asignación → venta en el punto → pago → saldo en cero", async ({ browser }) => {
  test.setTimeout(180_000);
  const owner = await asUser(browser, E2E.owner);

  // 1. Recibir la orden de compra sembrada sin recibir.
  await owner.goto(`/${E2E.slug}/compras`);
  await owner.getByRole("link", { name: "OC-0001" }).click();
  await owner.getByRole("link", { name: "Recibir" }).click();
  await owner.getByLabel("Piezas").fill("10");
  await owner.getByRole("button", { name: `Recibir ${E2E.cable}` }).click();
  await expect(owner.getByRole("tab").filter({ hasText: E2E.cable })).toContainText("10");

  // 2. Asignar 2 cables al punto, a crédito, a $70.
  await owner.goto(`/${E2E.slug}/inventario`);
  await owner.getByRole("row").filter({ hasText: E2E.cable }).getByLabel("Seleccionar").check();
  await owner.getByRole("button", { name: "Asignar a punto" }).click();
  const assign = owner.getByRole("dialog", { name: "Asignar a punto" });
  await assign.getByLabel("Punto").click();
  await owner.getByRole("option", { name: E2E.branchName }).click();
  await assign.locator('input[inputmode="numeric"]').first().fill("2");
  await assign.getByLabel("Aplicar precio a todos").fill("70");
  await assign.getByRole("button", { name: "Aplicar" }).click();
  await assign.getByRole("button", { name: "Enviar" }).click();
  await expect(assign).toBeHidden();

  // 3. El punto la recibe y vende una pieza con la venta rápida.
  const branch = await asUser(browser, E2E.branchUser);
  await branch.goto(`/${E2E.slug}/existencias`);
  await branch.getByRole("link", { name: "Revisar y recibir" }).click();
  await branch.getByRole("button", { name: "Recibir", exact: true }).click();
  await branch
    .getByRole("dialog")
    .getByRole("button", { name: /^Recibir/ })
    .click();
  await expect(branch.getByText("Recibida").first()).toBeVisible();

  await branch.getByRole("button", { name: "Venta rápida" }).click();
  const drawer = branch.getByRole("dialog", { name: "Venta rápida" });
  await drawer.getByLabel("Buscar producto").fill("Cable");
  await drawer.getByRole("button", { name: E2E.cable }).click();
  await drawer.getByRole("button", { name: /^Cobrar/ }).click();
  await expect(drawer).toBeHidden();

  // 4. La bodega cobra los $140 del cargo y el saldo queda en cero.
  await owner.goto(`/${E2E.slug}/cuentas/${E2E.branchId}`);
  await expect(owner.getByText("$140.00").first()).toBeVisible();
  await owner.getByRole("button", { name: "Registrar pago" }).click();
  const payment = owner.getByRole("dialog", { name: `Pago de ${E2E.branchName}` });
  await payment.getByLabel("Monto").fill("140");
  await payment.getByRole("button", { name: "Registrar pago" }).click();
  await expect(payment).toBeHidden();
  await expect(owner.getByRole("heading", { name: E2E.branchName }).locator("..")).toContainText(
    "$0.00",
  );
});
