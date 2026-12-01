// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authedRequest, createFakeAdminAuth, FakeAdminFirestore } from "./fake-admin";

/**
 * Fase 7 · ventas por servidor (D-7.1 a D-7.6). "vendedor" vende en la principal, "tiaventas" en
 * el punto "tia" (que recibe en consignación), "papasventas" en otro punto y "ops" opera la
 * principal (no vende). Héctor es otra bodega.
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
const { POST: saveTransfer } = await import("@/app/api/transfers/route");
const { POST: receiveTransfer } = await import("@/app/api/transfers/[transferId]/receive/route");
const { POST: returnTransfer } = await import("@/app/api/transfers/[transferId]/return/route");
const { POST: createSale } = await import("@/app/api/sales/route");
const { POST: cancelSale } = await import("@/app/api/sales/[saleId]/cancel/route");
const { POST: addPayment } = await import("@/app/api/sales/[saleId]/payments/route");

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

function post(path: string, uid: string, body: Record<string, unknown>, workspaceId = WID) {
  return authedRequest(`http://localhost${path}`, { uid, body: { workspaceId, ...body } });
}

const stockQty = (id: string) => Number(firestore.raw(`${W}/stock/${id}`)?.qty ?? 0);
const ledger = () => firestore.list(`${W}/branchLedger`).map((entry) => entry.data);

/** 5 cables a $100 y una laptop a $4,500 recibidos en la principal. */
async function seedStock() {
  const response = await createOrder(
    post("/api/inventory/purchase-orders", "primo", {
      order: {
        supplierId: null,
        purchasedAt: 1,
        totalPaidCents: 500000,
        lines: [
          { kind: "item", productId: "cable", qty: 5, unitCostCents: 10000 },
          { kind: "item", productId: "laptop", qty: 1, unitCostCents: 450000 },
        ],
      },
    }),
  );
  const { orderId } = await response.json();
  const lines = firestore.raw(`${W}/purchaseOrders/${orderId}`)?.lines as Array<{ lineId: string }>;
  await receive(
    post("/api/inventory/receive", "primo", {
      orderId,
      lineId: lines[0].lineId,
      condition: "good",
      qty: 5,
    }),
  );
  const unit = await receive(
    post("/api/inventory/receive", "primo", {
      orderId,
      lineId: lines[1].lineId,
      condition: "good",
      serial: "5CD1",
    }),
  );
  return { unitId: (await unit.json()).unitId as string };
}

function transferLines(transferId: string) {
  return firestore.raw(`${W}/transfers/${transferId}`)?.lines as Array<{
    lineId: string;
    productId: string;
  }>;
}

type Line = {
  productId: string;
  condition?: string;
  qty: number;
  unitIds?: string[];
  unitPriceCents: number;
};

async function sell(
  uid: string,
  locationId: string,
  lines: Line[],
  extra: Record<string, unknown> = {},
) {
  const response = await createSale(
    post("/api/sales", uid, {
      sale: {
        locationId,
        origin: "quick",
        lines: lines.map((line) => ({ condition: "good", unitIds: [], ...line })),
        paidCents: lines.reduce((sum, line) => sum + line.qty * line.unitPriceCents, 0),
        method: "cash",
        ...extra,
      },
    }),
  );
  return { response, body: await response.json() };
}

/** Asigna a "tia" en consignación y la recibe. */
async function consign(lines: unknown[], paymentMode = "consignment") {
  const response = await saveTransfer(
    post("/api/transfers", "primo", {
      transfer: { toLocationId: "tia", paymentMode, lines },
      transferId: null,
      send: true,
    }),
  );
  const { transferId } = await response.json();
  await receiveTransfer(
    post(`/api/transfers/${transferId}/receive`, "tiaops", {}),
    params({ transferId }),
  );
  return transferId as string;
}

function cancel(uid: string, saleId: string, reason = "Se equivocó de pieza") {
  return cancelSale(post(`/api/sales/${saleId}/cancel`, uid, { reason }), params({ saleId }));
}

const soldQty = (transferId: string) =>
  (firestore.raw(`${W}/transfers/${transferId}`)?.lines as Array<{ soldQty?: number }>).map(
    (line) => line.soldQty ?? 0,
  );

beforeEach(() => {
  firestore = new FakeAdminFirestore();
  state.firestore = firestore;
  for (const uid of [
    WID,
    "hector",
    "primo",
    "ops",
    "vendedor",
    "tiaventas",
    "papasventas",
    "tiaops",
  ]) {
    firestore.seed(`users/${uid}`, { roles: [], status: "active", displayName: uid });
  }
  firestore.seed(W, { status: "active", name: "Charly", ownerId: WID });
  firestore.seed("workspaces/hector", { status: "active", name: "Héctor", ownerId: "hector" });
  firestore.seed(`${W}/members/primo`, member({ main: "admin" }));
  firestore.seed(`${W}/members/ops`, member({ main: "operaciones" }));
  firestore.seed(`${W}/members/vendedor`, member({ main: "ventas" }));
  firestore.seed(`${W}/members/tiaventas`, member({ tia: "ventas" }));
  firestore.seed(`${W}/members/tiaops`, member({ tia: "operaciones" }));
  firestore.seed(`${W}/members/papasventas`, member({ papas: "ventas" }));
  for (const [id, name] of [
    ["tia", "Tía"],
    ["papas", "Papás"],
  ]) {
    firestore.seed(`${W}/branches/${id}`, {
      name,
      status: "active",
      defaultPaymentMode: "consignment",
      archivedAt: null,
    });
  }
  firestore.seed(`${W}/products/laptop`, product("Laptop HP", { serialized: true }));
  firestore.seed(`${W}/products/cable`, product("Cable"));
  firestore.seed(`${W}/productPricing/cable`, { directPriceCents: 15000 });
});

describe("vender en la principal", () => {
  it("ventas vende: descuenta stock, la serie queda vendida y el costo va aparte", async () => {
    const { unitId } = await seedStock();
    const { response, body } = await sell("vendedor", "main", [
      { productId: "cable", qty: 2, unitPriceCents: 15000 },
      { productId: "laptop", qty: 1, unitIds: [unitId], unitPriceCents: 650000 },
    ]);
    expect(response.status).toBe(201);
    expect(body).toMatchObject({ folio: "V-0001", warnings: [] });
    expect(stockQty("cable__good__main")).toBe(3);
    expect(stockQty("laptop__good__main")).toBe(0);
    expect(firestore.raw(`${W}/units/${unitId}`)).toMatchObject({
      status: "sold",
      locationId: "sold",
      lastLocationId: "main",
      saleId: body.saleId,
    });
    const sale = firestore.raw(`${W}/sales/${body.saleId}`);
    expect(sale).toMatchObject({
      totalCents: 680000,
      paidCents: 680000,
      soldByName: "vendedor",
      status: "completed",
    });
    expect((sale?.lines as Array<{ refPriceCents: number | null }>)[0].refPriceCents).toBe(15000);
    expect(JSON.stringify(sale)).not.toContain("costCents");
    expect(firestore.raw(`${W}/saleCosts/${body.saleId}`)?.totalCostCents).toBe(470000);
    expect(ledger()).toEqual([]);
    const movements = firestore.list(`${W}/stockMovements`).map((entry) => entry.data);
    expect(movements.filter((movement) => movement.type === "sale")).toHaveLength(2);
  });

  it("avisa (no bloquea) bajo costo; sin stock responde 409", async () => {
    await seedStock();
    const below = await sell("primo", "main", [
      { productId: "cable", qty: 1, unitPriceCents: 5000 },
    ]);
    expect(below.response.status).toBe(201);
    expect(below.body.warnings).toEqual(["“Cable” se vendió por debajo de su costo."]);
    const none = await sell("primo", "main", [
      { productId: "cable", qty: 9, unitPriceCents: 15000 },
    ]);
    expect(none.response.status).toBe(409);
  });

  it("operaciones no vende, otra bodega tampoco, y no se cobra más del total", async () => {
    await seedStock();
    expect(
      (await sell("ops", "main", [{ productId: "cable", qty: 1, unitPriceCents: 1 }])).response
        .status,
    ).toBe(403);
    expect(
      (await sell("hector", "main", [{ productId: "cable", qty: 1, unitPriceCents: 1 }])).response
        .status,
    ).toBe(403);
    const over = await sell(
      "primo",
      "main",
      [{ productId: "cable", qty: 1, unitPriceCents: 100 }],
      {
        paidCents: 200,
      },
    );
    expect(over.response.status).toBe(400);
  });
});

describe("vender en un punto", () => {
  it("consignación FIFO: consume la asignación más vieja y carga su precio a punto", async () => {
    await seedStock();
    const first = await consign([
      { productId: "cable", condition: "good", qty: 2, branchPriceCents: 28000 },
    ]);
    const second = await consign([
      { productId: "cable", condition: "good", qty: 2, branchPriceCents: 30000 },
    ]);
    const { response, body } = await sell("tiaventas", "tia", [
      { productId: "cable", qty: 3, unitPriceCents: 35000 },
    ]);
    expect(response.status).toBe(201);
    expect(stockQty("cable__good__tia")).toBe(1);
    expect(soldQty(first)).toEqual([2]);
    expect(soldQty(second)).toEqual([1]);
    expect(ledger()).toEqual([
      expect.objectContaining({
        type: "charge",
        amountCents: 86000,
        refType: "sale",
        refId: body.saleId,
      }),
    ]);
    const line = (
      firestore.raw(`${W}/sales/${body.saleId}`)?.lines as Array<Record<string, unknown>>
    )[0];
    expect(line.refPriceCents).toBe(28000);
  });

  it("crédito no vuelve a cargar al vender; bajo precio a punto avisa", async () => {
    await seedStock();
    await consign(
      [{ productId: "cable", condition: "good", qty: 2, branchPriceCents: 28000 }],
      "credit",
    );
    const charges = ledger().length;
    const { response, body } = await sell("tiaventas", "tia", [
      { productId: "cable", qty: 1, unitPriceCents: 20000 },
    ]);
    expect(response.status).toBe(201);
    expect(body.warnings).toEqual(["“Cable” se vendió por debajo del precio a punto."]);
    expect(ledger()).toHaveLength(charges);
  });

  it("el vendedor de Papás no vende en Tía ni el stock de Tía", async () => {
    await seedStock();
    await consign([{ productId: "cable", condition: "good", qty: 2, branchPriceCents: 28000 }]);
    const atTia = await sell("papasventas", "tia", [
      { productId: "cable", qty: 1, unitPriceCents: 35000 },
    ]);
    expect(atTia.response.status).toBe(403);
    const atPapas = await sell("papasventas", "papas", [
      { productId: "cable", qty: 1, unitPriceCents: 35000 },
    ]);
    expect(atPapas.response.status).toBe(409);
  });

  it("una serie se vende en el punto atada a su asignación", async () => {
    const { unitId } = await seedStock();
    const transferId = await consign([
      {
        productId: "laptop",
        condition: "good",
        qty: 1,
        unitIds: [unitId],
        branchPriceCents: 600000,
      },
    ]);
    const { response } = await sell("tiaventas", "tia", [
      { productId: "laptop", qty: 1, unitIds: [unitId], unitPriceCents: 700000 },
    ]);
    expect(response.status).toBe(201);
    expect(soldQty(transferId)).toEqual([1]);
    expect(ledger()).toEqual([expect.objectContaining({ type: "charge", amountCents: 600000 })]);
    // Lo vendido ya no se puede devolver a la bodega.
    const lines = transferLines(transferId);
    const back = await returnTransfer(
      post(`/api/transfers/${transferId}/return`, "tiaops", {
        lines: [{ lineId: lines[0].lineId, unitIds: [unitId] }],
        reason: null,
      }),
      params({ transferId }),
    );
    expect(back.status).toBe(409);
  });
});

describe("cancelar y abonar", () => {
  it("cancelar regresa piezas, capas, lo vendido de la asignación y el cargo", async () => {
    await seedStock();
    const transferId = await consign([
      { productId: "cable", condition: "good", qty: 2, branchPriceCents: 28000 },
    ]);
    const layerBefore = firestore
      .list(`${W}/stockCostLayers`)
      .find((layer) => layer.data.locationId === "tia")?.data;
    const { body } = await sell("tiaventas", "tia", [
      { productId: "cable", qty: 2, unitPriceCents: 35000 },
    ]);
    expect((await cancel("tiaventas", body.saleId)).status).toBe(403);
    // El admin de la principal no opera ventas de un punto (1-dic-2026); el dueño sí.
    expect((await cancel("primo", body.saleId)).status).toBe(403);
    const response = await cancel(WID, body.saleId);
    expect(response.status).toBe(200);
    expect(stockQty("cable__good__tia")).toBe(2);
    expect(soldQty(transferId)).toEqual([0]);
    const layerAfter = firestore
      .list(`${W}/stockCostLayers`)
      .find((layer) => layer.data.locationId === "tia")?.data;
    expect(layerAfter).toMatchObject({
      qtyRemaining: layerBefore?.qtyRemaining,
      costRemainingCents: layerBefore?.costRemainingCents,
    });
    expect(ledger().map((entry) => entry.amountCents)).toEqual([56000, -56000]);
    expect(firestore.raw(`${W}/sales/${body.saleId}`)).toMatchObject({
      status: "cancelled",
      cancelReason: "Se equivocó de pieza",
    });
    expect((await cancel(WID, body.saleId)).status).toBe(409);
  });

  it("cancelar una serie la regresa a inventario", async () => {
    const { unitId } = await seedStock();
    const { body } = await sell("vendedor", "main", [
      { productId: "laptop", qty: 1, unitIds: [unitId], unitPriceCents: 650000 },
    ]);
    expect((await cancel("vendedor", body.saleId)).status).toBe(403);
    expect((await cancel("primo", body.saleId)).status).toBe(200);
    expect(firestore.raw(`${W}/units/${unitId}`)).toMatchObject({
      status: "in_stock",
      locationId: "main",
      saleId: null,
    });
    expect(stockQty("laptop__good__main")).toBe(1);
  });

  it("pago parcial y abonos hasta el total", async () => {
    await seedStock();
    const { body } = await sell(
      "vendedor",
      "main",
      [{ productId: "cable", qty: 2, unitPriceCents: 15000 }],
      {
        origin: "normal",
        paidCents: 10000,
      },
    );
    const pay = (amountCents: number) =>
      addPayment(
        post(`/api/sales/${body.saleId}/payments`, "vendedor", { amountCents, method: "transfer" }),
        params({ saleId: body.saleId }),
      );
    expect((await pay(30000)).status).toBe(409);
    // Fase 17: la referencia lleva máximo 80 caracteres.
    const withReference = (reference: string) =>
      addPayment(
        post(`/api/sales/${body.saleId}/payments`, "vendedor", {
          amountCents: 5000,
          method: "card",
          reference,
        }),
        params({ saleId: body.saleId }),
      );
    expect((await withReference("x".repeat(81))).status).toBe(400);
    expect((await withReference(" MP-4829 ")).status).toBe(200);
    expect((await pay(15000)).status).toBe(200);
    const payments = firestore.raw(`${W}/sales/${body.saleId}`)?.payments as Array<{
      reference: string | null;
    }>;
    expect(payments.map((payment) => payment.reference)).toEqual([null, "MP-4829", null]);
    expect(firestore.raw(`${W}/sales/${body.saleId}`)).toMatchObject({ paidCents: 30000 });
    expect((firestore.raw(`${W}/sales/${body.saleId}`)?.payments as unknown[]).length).toBe(3);
  });
});
