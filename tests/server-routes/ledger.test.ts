// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authedRequest, createFakeAdminAuth, FakeAdminFirestore } from "./fake-admin";

/**
 * Fase 9 · cuenta corriente: el saldo denormalizado cuadra con el libro en los tres modos de pago
 * y sólo el admin de la principal asienta pagos y ajustes. Mismo elenco que la Fase 7: "vendedor" vende en la principal, "tiaventas" en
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
const { POST: recordPayment } = await import("@/app/api/ledger/payments/route");
const { POST: recordAdjustment } = await import("@/app/api/ledger/adjustments/route");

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

const balance = (branchId = "tia") =>
  Number(firestore.raw(`${W}/branchBalances/${branchId}`)?.balanceCents ?? 0);
const bookBalance = () =>
  ledger().reduce(
    (sum, entry) =>
      sum + (entry.type === "payment" ? -Number(entry.amountCents) : Number(entry.amountCents)),
    0,
  );
const cables = (qty: number) => [
  { productId: "cable", condition: "good", qty, branchPriceCents: 28000 },
];

describe("saldo del punto", () => {
  it("crédito carga al asignar y la devolución lo revierte", async () => {
    await seedStock();
    const transferId = await consign(cables(3), "credit");
    expect(balance()).toBe(84000);
    const lines = transferLines(transferId);
    await returnTransfer(
      post(`/api/transfers/${transferId}/return`, "tiaops", {
        lines: [{ lineId: lines[0].lineId, qty: 1 }],
        reason: null,
      }),
      params({ transferId }),
    );
    expect(balance()).toBe(56000);
    expect(balance()).toBe(bookBalance());
  });

  it("prepago deja el saldo en cero con cargo y pago", async () => {
    await seedStock();
    await consign(cables(2), "prepaid");
    expect(ledger().map((entry) => entry.type)).toEqual(["charge", "payment"]);
    expect(balance()).toBe(0);
    expect(firestore.raw(`${W}/branchBalances/tia`)).toMatchObject({
      chargesCents: 56000,
      paymentsCents: 56000,
    });
  });

  it("consignación carga al vender y cancelar la venta lo revierte", async () => {
    await seedStock();
    await consign(cables(2));
    expect(balance()).toBe(0);
    const { body } = await sell("tiaventas", "tia", [
      { productId: "cable", qty: 1, unitPriceCents: 35000 },
    ]);
    expect(balance()).toBe(28000);
    await cancel("primo", body.saleId);
    expect(balance()).toBe(0);
    expect(balance()).toBe(bookBalance());
  });
});

describe("pagos y ajustes", () => {
  function pay(uid: string, amountCents: number, branchId = "tia") {
    return recordPayment(
      post("/api/ledger/payments", uid, { branchId, amountCents, method: "cash", note: null }),
    );
  }
  function adjust(uid: string, amountCents: number, reason = "Pieza dañada en el traslado") {
    return recordAdjustment(
      post("/api/ledger/adjustments", uid, { branchId: "tia", amountCents, reason }),
    );
  }

  it("sólo el admin de la principal asienta pagos", async () => {
    await seedStock();
    await consign(cables(3), "credit");
    expect((await pay("vendedor", 10000)).status).toBe(403);
    expect((await pay("tiaventas", 10000)).status).toBe(403);
    expect((await pay("primo", 10000, "nadie")).status).toBe(404);
    expect((await pay("primo", 50000)).status).toBe(201);
    expect(balance()).toBe(34000);
    const entry = ledger().find((candidate) => candidate.type === "payment");
    expect(entry).toMatchObject({ method: "cash", refType: "manual", actorName: "primo" });
  });

  it("ajustes con motivo, a favor o en contra", async () => {
    await seedStock();
    await consign(cables(1), "credit");
    expect((await adjust("primo", 0)).status).toBe(400);
    expect((await adjust("primo", -5000, "")).status).toBe(400);
    expect((await adjust("primo", -5000)).status).toBe(201);
    expect((await adjust("primo", 1000)).status).toBe(201);
    expect(balance()).toBe(24000);
    expect(balance()).toBe(bookBalance());
    expect((await adjust("ops", 1000)).status).toBe(403);
  });
});
