// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authedRequest, createFakeAdminAuth, FakeAdminFirestore } from "./fake-admin";

/** Fase 10 · rentabilidad: lo vendido se liga a su compra por las capas y las series. */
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
const { POST: createSale } = await import("@/app/api/sales/route");
const { POST: report } = await import("@/app/api/reports/profitability/route");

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

function post(path: string, uid: string, body: Record<string, unknown>) {
  return authedRequest(`http://localhost${path}`, { uid, body: { workspaceId: WID, ...body } });
}

/** 5 cables a $100 y una laptop a $4,500 de "steren", pagados $5,000. */
async function seedStock() {
  const response = await createOrder(
    post("/api/inventory/purchase-orders", "primo", {
      order: {
        supplierId: "steren",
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
  return { orderId, unitId: (await unit.json()).unitId as string };
}

function sell(lines: Array<Record<string, unknown>>, paidCents: number) {
  return createSale(
    post("/api/sales", "primo", {
      sale: {
        locationId: "main",
        origin: "quick",
        customerId: null,
        lines,
        paidCents,
        method: "cash",
      },
    }),
  );
}

beforeEach(() => {
  firestore = new FakeAdminFirestore();
  state.firestore = firestore;
  for (const uid of [WID, "primo", "vendedor"]) {
    firestore.seed(`users/${uid}`, { roles: [], status: "active", displayName: uid });
  }
  firestore.seed(W, { status: "active", name: "Charly", ownerId: WID, username: "cdr" });
  firestore.seed(`${W}/members/primo`, member({ main: "admin" }));
  firestore.seed(`${W}/members/vendedor`, member({ main: "ventas" }));
  firestore.seed(`${W}/people/steren`, { name: "Steren", supplier: true, archivedAt: null });
  firestore.seed(`${W}/products/laptop`, product("Laptop HP", { serialized: true }));
  firestore.seed(`${W}/products/cable`, product("Cable"));
  firestore.seed(`${W}/productPricing/cable`, { directPriceCents: 15000, updatedAt: 1 });
});

describe("rentabilidad por compra y producto", () => {
  it("sólo el admin de la principal; liga ventas por capa y por serie", async () => {
    const { orderId, unitId } = await seedStock();
    expect((await report(post("/api/reports/profitability", "vendedor", {}))).status).toBe(403);

    await sell(
      [{ productId: "cable", condition: "good", qty: 2, unitIds: [], unitPriceCents: 15000 }],
      30000,
    );
    let body = await (await report(post("/api/reports/profitability", "primo", {}))).json();
    let order = body.orders.find((row: { orderId: string }) => row.orderId === orderId);
    expect(order).toMatchObject({
      paidCents: 500000,
      recoveredCents: 30000,
      soldQty: 2,
      remainingQty: 4,
      projectedCents: 45000,
      unpricedQty: 1,
      open: true,
      receivedQty: 6,
    });

    await sell(
      [
        {
          productId: "laptop",
          condition: "good",
          qty: 1,
          unitIds: [unitId],
          unitPriceCents: 520000,
        },
      ],
      520000,
    );
    body = await (await report(post("/api/reports/profitability", "primo", {}))).json();
    order = body.orders.find((row: { orderId: string }) => row.orderId === orderId);
    expect(order.recoveredCents).toBe(550000);
    expect(order.resultCents).toBe(50000);
    expect(body.unattributedQty).toBe(0);
    const laptop = body.products.find((row: { productId: string }) => row.productId === "laptop");
    expect(laptop).toMatchObject({ name: "Laptop HP", soldQty: 1, marginCents: 70000 });
    expect(body.suppliers[0]).toMatchObject({ name: "Steren", orders: 1 });
  });
});
