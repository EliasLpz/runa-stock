// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authedRequest, createFakeAdminAuth, FakeAdminFirestore } from "./fake-admin";

/**
 * Fase 5 · reclasificar, reparar y dar de baja por servidor (D-5.2 a D-5.5). Misma bodega de la
 * Fase 4: el primo es admin de la principal, "ops" es operaciones, "vendedor" es ventas,
 * "tiaops" opera el punto "tia" y Héctor es otra bodega.
 */
const WID = "charly";
const W = `workspaces/${WID}`;

const state = vi.hoisted(() => ({ firestore: null as unknown }));

vi.mock("@/shared/api/firebase-admin", () => ({
  getAdminFirestore: () => state.firestore,
  getAdminAuth: () => createFakeAdminAuth({}),
  getAdminStorageBucket: () => null,
  getStorageBucketName: () => "test-bucket",
}));

const { POST: createOrder } = await import("@/app/api/inventory/purchase-orders/route");
const { POST: receive } = await import("@/app/api/inventory/receive/route");
const { POST: closeBundle } =
  await import("@/app/api/inventory/purchase-orders/[orderId]/close-bundle/route");
const { POST: reclassify } = await import("@/app/api/inventory/reclassify/route");
const { POST: writeOff } = await import("@/app/api/inventory/write-off/route");
const { POST: sendRepair } = await import("@/app/api/inventory/repairs/route");
const { POST: returnRepair } = await import("@/app/api/inventory/repairs/[repairId]/return/route");
const { POST: repairCost } = await import("@/app/api/inventory/repairs/[repairId]/cost/route");

let firestore: FakeAdminFirestore;

function member(access: Record<string, string>) {
  return {
    status: "active",
    access,
    locationIds: Object.keys(access),
    workspaceStatus: "active",
    suspendedLocations: [],
  };
}

function product(name: string, extra: Record<string, unknown> = {}) {
  return {
    name,
    brand: null,
    model: null,
    category: null,
    barcodes: [],
    supplierId: null,
    images: [],
    publicPriceCents: null,
    serialized: false,
    notes: null,
    createdAt: 1,
    archivedAt: null,
    ...extra,
  };
}

function params<T>(value: T) {
  return { params: Promise.resolve(value) } as never;
}

function post(path: string, uid: string, body: Record<string, unknown>) {
  return authedRequest(`http://localhost${path}`, { uid, body: { workspaceId: WID, ...body } });
}

const stockQty = (id: string) => Number(firestore.raw(`${W}/stock/${id}`)?.qty ?? 0);
const layers = () => firestore.list(`${W}/stockCostLayers`);
const movements = (type: string) =>
  firestore.list(`${W}/stockMovements`).filter((movement) => movement.data.type === type);

/** Orden con 5 cables a $100, una laptop a $4,500 y una caja surtida de $3,000. */
async function seedOrder() {
  const response = await createOrder(
    post("/api/inventory/purchase-orders", "primo", {
      order: {
        supplierId: "steren",
        purchasedAt: 1,
        totalPaidCents: 800000,
        lines: [
          { kind: "item", productId: "cable", qty: 5, unitCostCents: 10000 },
          { kind: "item", productId: "laptop", qty: 1, unitCostCents: 450000 },
          { kind: "bundle", label: "Caja surtida", bundleTotalCents: 300000 },
        ],
      },
    }),
  );
  const { orderId } = await response.json();
  const lines = firestore.raw(`${W}/purchaseOrders/${orderId}`)?.lines as Array<{
    lineId: string;
  }>;
  return { orderId: orderId as string, lineIds: lines.map((line) => line.lineId) };
}

async function doReceive(body: Record<string, unknown>) {
  const response = await receive(
    post("/api/inventory/receive", "ops", { condition: "good", ...body }),
  );
  return response.json();
}

beforeEach(() => {
  firestore = new FakeAdminFirestore();
  state.firestore = firestore;
  for (const uid of [WID, "hector", "primo", "ops", "tiaops", "vendedor"]) {
    firestore.seed(`users/${uid}`, { roles: [], status: "active", displayName: uid });
  }
  firestore.seed(W, { status: "active", name: "Charly", ownerId: WID });
  firestore.seed("workspaces/hector", { status: "active", name: "Héctor", ownerId: "hector" });
  firestore.seed(`${W}/members/primo`, member({ main: "admin" }));
  firestore.seed(`${W}/members/ops`, member({ main: "operaciones" }));
  firestore.seed(`${W}/members/tiaops`, member({ tia: "operaciones" }));
  firestore.seed(`${W}/members/vendedor`, member({ main: "ventas" }));
  firestore.seed(`${W}/people/tecnico`, {
    name: "Juan técnico",
    supplier: true,
    supplierType: "repair",
    archivedAt: null,
  });
  firestore.seed(`${W}/products/laptop`, product("Laptop HP", { serialized: true }));
  firestore.seed(`${W}/products/cable`, product("Cable", { publicPriceCents: 10000 }));
  firestore.seed(`${W}/products/bocina`, product("Bocina", { publicPriceCents: 70000 }));
});

describe("reclasificar", () => {
  const cableGood = { kind: "quantity", productId: "cable", condition: "good", locationId: "main" };

  it("parte la capa de costo hacia la nueva condición y deja el movimiento", async () => {
    const { lineIds, orderId } = await seedOrder();
    await doReceive({ orderId, lineId: lineIds[0], qty: 5 });
    const response = await reclassify(
      post("/api/inventory/reclassify", "ops", {
        target: { ...cableGood, qty: 2 },
        toCondition: "detail",
        reason: "Caja golpeada",
      }),
    );
    expect(response.status).toBe(200);
    expect(stockQty("cable__good__main")).toBe(3);
    expect(stockQty("cable__detail__main")).toBe(2);
    const byCondition = Object.fromEntries(
      layers().map((layer) => [layer.data.condition, layer.data]),
    );
    expect(byCondition.good).toMatchObject({ qtyRemaining: 3, costRemainingCents: 30000 });
    expect(byCondition.detail).toMatchObject({
      qtyReceived: 2,
      qtyRemaining: 2,
      costRemainingCents: 20000,
    });
    const [movement] = movements("reclassify");
    expect(movement.data).toMatchObject({
      fromCondition: "good",
      condition: "detail",
      qty: 2,
      reason: "Caja golpeada",
    });
  });

  it("no mueve más piezas de las que hay ni a la misma condición", async () => {
    const { lineIds, orderId } = await seedOrder();
    await doReceive({ orderId, lineId: lineIds[0], qty: 1 });
    const tooMany = await reclassify(
      post("/api/inventory/reclassify", "ops", {
        target: { ...cableGood, qty: 2 },
        toCondition: "detail",
      }),
    );
    expect(tooMany.status).toBe(409);
    const same = await reclassify(
      post("/api/inventory/reclassify", "ops", {
        target: { ...cableGood, qty: 1 },
        toCondition: "good",
      }),
    );
    expect(same.status).toBe(409);
    expect(stockQty("cable__good__main")).toBe(1);
  });

  it("una unidad serializada cambia de condición por su id", async () => {
    const { lineIds, orderId } = await seedOrder();
    const { unitId } = await doReceive({ orderId, lineId: lineIds[1], serial: "5CD1" });
    const response = await reclassify(
      post("/api/inventory/reclassify", "primo", {
        target: { kind: "units", unitIds: [unitId] },
        toCondition: "repairable",
      }),
    );
    expect(response.status).toBe(200);
    expect(firestore.raw(`${W}/units/${unitId}`)?.condition).toBe("repairable");
    expect(stockQty("laptop__good__main")).toBe(0);
    expect(stockQty("laptop__repairable__main")).toBe(1);
    // Por cantidad no se puede mover un serializado.
    const asQuantity = await reclassify(
      post("/api/inventory/reclassify", "primo", {
        target: {
          kind: "quantity",
          productId: "laptop",
          condition: "repairable",
          locationId: "main",
          qty: 1,
        },
        toCondition: "good",
      }),
    );
    expect(asQuantity.status).toBe(409);
  });

  it("ventas, un punto y otra bodega no reclasifican", async () => {
    const { lineIds, orderId } = await seedOrder();
    await doReceive({ orderId, lineId: lineIds[0], qty: 2 });
    for (const uid of ["vendedor", "tiaops", "hector"]) {
      const response = await reclassify(
        post("/api/inventory/reclassify", uid, {
          target: { ...cableGood, qty: 1 },
          toCondition: "scrap",
        }),
      );
      expect(response.status).toBe(403);
    }
    expect(stockQty("cable__good__main")).toBe(2);
  });

  it("reclasificar a merma y volver a prorratear deja esa pieza en $0", async () => {
    const { lineIds, orderId } = await seedOrder();
    const box = { orderId, lineId: lineIds[2] };
    await doReceive({ ...box, productId: "cable", qty: 3 });
    await doReceive({ ...box, productId: "bocina" });
    await closeBundle(
      post(`/api/inventory/purchase-orders/${orderId}/close-bundle`, "primo", {
        lineId: box.lineId,
      }),
      params({ orderId }),
    );
    await reclassify(
      post("/api/inventory/reclassify", "ops", {
        target: {
          kind: "quantity",
          productId: "bocina",
          condition: "good",
          locationId: "main",
          qty: 1,
        },
        toCondition: "scrap",
      }),
    );
    await closeBundle(
      post(`/api/inventory/purchase-orders/${orderId}/close-bundle`, "primo", {
        lineId: box.lineId,
      }),
      params({ orderId }),
    );
    const boxLayers = layers().filter((layer) => layer.data.lineId === box.lineId);
    const total = boxLayers.reduce((sum, layer) => sum + Number(layer.data.totalCostCents), 0);
    expect(total).toBe(300000);
    const scrap = boxLayers.find((layer) => layer.data.condition === "scrap");
    expect(scrap?.data.totalCostCents).toBe(0);
    expect(firestore.raw(`${W}/productCosts/bocina`)).toMatchObject({ costedQty: 0 });
    expect(firestore.raw(`${W}/productCosts/cable`)).toMatchObject({
      costedQty: 3,
      costedTotalCents: 300000,
    });
  });
});

describe("reparaciones", () => {
  async function sendLaptop() {
    const { lineIds, orderId } = await seedOrder();
    const { unitId } = await doReceive({ orderId, lineId: lineIds[1], serial: "5CD1" });
    const response = await sendRepair(
      post("/api/inventory/repairs", "ops", {
        supplierId: "tecnico",
        target: { kind: "unit", unitId },
        notes: "No enciende",
      }),
    );
    return { unitId: unitId as string, response, body: await response.json() };
  }

  function doReturn(uid: string, repairId: string, body: Record<string, unknown>) {
    return returnRepair(
      post(`/api/inventory/repairs/${repairId}/return`, uid, body),
      params({ repairId }),
    );
  }

  it("manda una laptop al técnico: ubicación, condición, folio y espejo sin costo", async () => {
    const { unitId, response, body } = await sendLaptop();
    expect(response.status).toBe(201);
    expect(body.folio).toBe("REP-0001");
    expect(firestore.raw(`${W}/units/${unitId}`)).toMatchObject({
      condition: "in_repair",
      locationId: "repair:tecnico",
      repairId: body.repairId,
    });
    expect(stockQty("laptop__good__main")).toBe(0);
    expect(stockQty("laptop__in_repair__repair:tecnico")).toBe(1);
    expect(firestore.raw(`${W}/repairs/${body.repairId}`)).toMatchObject({
      status: "sent",
      costCents: null,
      serial: "5CD1",
    });
    expect(firestore.raw(`${W}/repairViews/${body.repairId}`)).not.toHaveProperty("costCents");
    expect(movements("repair_send")).toHaveLength(1);
  });

  it("regresa con su condición y el costo de la reparación se suma a la pieza", async () => {
    const { unitId, body } = await sendLaptop();
    const denied = await doReturn("ops", body.repairId, {
      outcome: "back",
      resultCondition: "good",
      costCents: 80000,
    });
    expect(denied.status).toBe(403);
    const response = await doReturn("primo", body.repairId, {
      outcome: "back",
      resultCondition: "detail",
      costCents: 80000,
    });
    expect(response.status).toBe(200);
    expect(firestore.raw(`${W}/units/${unitId}`)).toMatchObject({
      condition: "detail",
      locationId: "main",
      repairId: null,
    });
    expect(firestore.raw(`${W}/unitCosts/${unitId}`)).toMatchObject({
      costCents: 450000,
      repairCostsCents: 80000,
    });
    expect(stockQty("laptop__detail__main")).toBe(1);
    expect(stockQty("laptop__in_repair__repair:tecnico")).toBe(0);
    expect(firestore.raw(`${W}/repairViews/${body.repairId}`)).toMatchObject({
      status: "back",
      hasCost: true,
    });
    expect((await doReturn("primo", body.repairId, { outcome: "lost" })).status).toBe(409);
  });

  it("operaciones la regresa sin costo y el admin lo captura después", async () => {
    const { unitId, body } = await sendLaptop();
    await doReturn("ops", body.repairId, { outcome: "back", resultCondition: "good" });
    const cost = (uid: string, costCents: number) =>
      repairCost(
        post(`/api/inventory/repairs/${body.repairId}/cost`, uid, { costCents }),
        params({ repairId: body.repairId }),
      );
    expect((await cost("ops", 50000)).status).toBe(403);
    expect((await cost("primo", 50000)).status).toBe(200);
    expect((await cost("primo", 60000)).status).toBe(200);
    expect(firestore.raw(`${W}/unitCosts/${unitId}`)?.repairCostsCents).toBe(60000);
    expect(firestore.raw(`${W}/repairs/${body.repairId}`)?.costCents).toBe(60000);
  });

  it("perdida en reparación: la unidad queda dada de baja con su costo como merma", async () => {
    const { unitId, body } = await sendLaptop();
    const response = await doReturn("primo", body.repairId, { outcome: "lost", costCents: 0 });
    expect(response.status).toBe(200);
    expect(firestore.raw(`${W}/units/${unitId}`)).toMatchObject({
      status: "written_off",
      locationId: "written_off",
    });
    expect(stockQty("laptop__in_repair__repair:tecnico")).toBe(0);
    const [loss] = firestore.list(`${W}/movementCosts`);
    expect(loss.data).toMatchObject({ type: "repair_lost", costCents: 450000 });
  });

  it("piezas por cantidad: exige caja prorrateada y congela su costo con la reparación", async () => {
    const { lineIds, orderId } = await seedOrder();
    const box = { orderId, lineId: lineIds[2] };
    await doReceive({ ...box, productId: "cable", qty: 3 });
    await doReceive({ ...box, productId: "bocina", condition: "repairable" });
    const send = () =>
      sendRepair(
        post("/api/inventory/repairs", "ops", {
          supplierId: "tecnico",
          target: { kind: "quantity", productId: "bocina", condition: "repairable", qty: 1 },
        }),
      );
    expect((await send()).status).toBe(409);
    const closeBox = () =>
      closeBundle(
        post(`/api/inventory/purchase-orders/${orderId}/close-bundle`, "primo", {
          lineId: box.lineId,
        }),
        params({ orderId }),
      );
    await closeBox();
    const sent = await send();
    expect(sent.status).toBe(201);
    const { repairId } = await sent.json();
    const inRepair = layers().find((layer) => layer.data.repairId === repairId);
    expect(inRepair?.data).toMatchObject({
      locationId: "repair:tecnico",
      condition: "in_repair",
      frozen: true,
      costRemainingCents: 210000,
    });
    await doReturn("primo", repairId, {
      outcome: "back",
      resultCondition: "good",
      costCents: 15000,
    });
    const repaired = layers().find(
      (layer) => layer.data.repairId === repairId && layer.data.qtyRemaining === 1,
    );
    expect(repaired?.data).toMatchObject({
      locationId: "main",
      condition: "good",
      costRemainingCents: 225000,
    });
    expect(stockQty("bocina__good__main")).toBe(1);

    // Llega otra pieza a la caja y se vuelve a prorratear: la bocina reparada no se toca.
    await doReceive({ ...box, productId: "cable" });
    await closeBox();
    const after = layers().find((layer) => layer.id === repaired?.id);
    expect(after?.data.costRemainingCents).toBe(225000);
    const boxLayers = layers().filter((layer) => layer.data.lineId === box.lineId);
    const cables = boxLayers.find(
      (layer) => layer.data.productId === "cable" && layer.data.qtyRemaining === 4,
    );
    expect(cables?.data.costRemainingCents).toBe(90000);
  });
});

describe("baja definitiva", () => {
  it("exige motivo; la unidad queda written_off y su costo va a movementCosts", async () => {
    const { lineIds, orderId } = await seedOrder();
    const { unitId } = await doReceive({ orderId, lineId: lineIds[1], serial: "5CD1" });
    const target = { kind: "units", unitIds: [unitId] };
    expect((await writeOff(post("/api/inventory/write-off", "ops", { target }))).status).toBe(400);
    const response = await writeOff(
      post("/api/inventory/write-off", "ops", { target, reason: "Pantalla rota sin arreglo" }),
    );
    expect(response.status).toBe(200);
    expect(firestore.raw(`${W}/units/${unitId}`)).toMatchObject({
      status: "written_off",
      writeOffReason: "Pantalla rota sin arreglo",
      lastLocationId: "main",
    });
    expect(stockQty("laptop__good__main")).toBe(0);
    const [loss] = firestore.list(`${W}/movementCosts`);
    expect(loss.data).toMatchObject({ type: "write_off", costCents: 450000 });
    const again = await writeOff(
      post("/api/inventory/write-off", "ops", { target, reason: "Otra vez" }),
    );
    expect(again.status).toBe(409);
  });

  it("piezas por cantidad consumen su capa como una venta", async () => {
    const { lineIds, orderId } = await seedOrder();
    await doReceive({ orderId, lineId: lineIds[0], qty: 5 });
    const response = await writeOff(
      post("/api/inventory/write-off", "primo", {
        target: {
          kind: "quantity",
          productId: "cable",
          condition: "good",
          locationId: "main",
          qty: 2,
        },
        reason: "Mordidos por el perro",
      }),
    );
    expect(response.status).toBe(200);
    expect(stockQty("cable__good__main")).toBe(3);
    const [layer] = layers();
    expect(layer.data).toMatchObject({
      qtyReceived: 5,
      qtyRemaining: 3,
      costRemainingCents: 30000,
    });
    expect(firestore.list(`${W}/movementCosts`)[0].data.costCents).toBe(20000);
    expect(movements("write_off")[0].data).not.toHaveProperty("costCents");
  });
});
