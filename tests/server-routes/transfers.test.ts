// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authedRequest, createFakeAdminAuth, FakeAdminFirestore } from "./fake-admin";

/**
 * Fase 6 · asignaciones a puntos por servidor (D-6.1 a D-6.7). Charly asigna al punto "tia":
 * "vendedor" es ventas de la principal, "ops" operaciones de la principal, "tiaops" opera el punto
 * y "papasops" opera otro punto. Héctor es otra bodega.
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
const { POST: cancelTransfer } = await import("@/app/api/transfers/[transferId]/cancel/route");
const { GET: availability } = await import("@/app/api/inventory/availability/route");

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

function transferBody(unitId: string, extra: Record<string, unknown> = {}) {
  return {
    toLocationId: "tia",
    paymentMode: "credit",
    lines: [
      { productId: "cable", condition: "good", qty: 3, branchPriceCents: 28000 },
      {
        productId: "laptop",
        condition: "good",
        qty: 1,
        unitIds: [unitId],
        branchPriceCents: 600000,
      },
    ],
    ...extra,
  };
}

async function send(
  uid: string,
  transfer: Record<string, unknown>,
  transferId: string | null = null,
) {
  const response = await saveTransfer(
    post("/api/transfers", uid, { transfer, transferId, send: true }),
  );
  return { response, body: await response.json() };
}

function doReceive(uid: string, transferId: string) {
  return receiveTransfer(
    post(`/api/transfers/${transferId}/receive`, uid, {}),
    params({ transferId }),
  );
}

function doReturn(uid: string, transferId: string, lines: unknown[], reason = "No se vendió") {
  return returnTransfer(
    post(`/api/transfers/${transferId}/return`, uid, { lines, reason }),
    params({ transferId }),
  );
}

function transferLines(transferId: string) {
  return firestore.raw(`${W}/transfers/${transferId}`)?.lines as Array<{
    lineId: string;
    productId: string;
  }>;
}

beforeEach(() => {
  firestore = new FakeAdminFirestore();
  state.firestore = firestore;
  for (const uid of [WID, "hector", "primo", "ops", "vendedor", "tiaops", "papasops"]) {
    firestore.seed(`users/${uid}`, { roles: [], status: "active", displayName: uid });
  }
  firestore.seed(W, { status: "active", name: "Charly", ownerId: WID });
  firestore.seed("workspaces/hector", { status: "active", name: "Héctor", ownerId: "hector" });
  firestore.seed(`${W}/members/primo`, member({ main: "admin" }));
  firestore.seed(`${W}/members/ops`, member({ main: "operaciones" }));
  firestore.seed(`${W}/members/vendedor`, member({ main: "ventas" }));
  firestore.seed(`${W}/members/tiaops`, member({ tia: "operaciones" }));
  firestore.seed(`${W}/members/papasops`, member({ papas: "operaciones" }));
  firestore.seed(`${W}/branches/tia`, {
    name: "Tía",
    status: "active",
    defaultPaymentMode: "credit",
    archivedAt: null,
  });
  firestore.seed(`${W}/products/laptop`, product("Laptop HP", { serialized: true }));
  firestore.seed(`${W}/products/cable`, product("Cable"));
});

describe("enviar", () => {
  it("ventas asigna en bloque: sale de la principal, queda en camino y nace el cargo", async () => {
    const { unitId } = await seedStock();
    const { response, body } = await send("vendedor", transferBody(unitId));
    expect(response.status).toBe(201);
    expect(body).toMatchObject({ folio: "AS-0001", status: "sent", warnings: [] });
    const transit = `transit:${body.transferId}`;
    expect(stockQty("cable__good__main")).toBe(2);
    expect(stockQty(`cable__good__${transit}`)).toBe(3);
    expect(stockQty(`laptop__good__${transit}`)).toBe(1);
    expect(firestore.raw(`${W}/units/${unitId}`)).toMatchObject({
      status: "assigned",
      locationId: transit,
    });
    expect(firestore.raw(`${W}/transfers/${body.transferId}`)).toMatchObject({
      totalCents: 684000,
      toLocationName: "Tía",
    });
    expect(ledger()).toEqual([expect.objectContaining({ type: "charge", amountCents: 684000 })]);
    expect(firestore.raw(`${W}/branchPrices/tia__cable`)?.priceCents).toBe(28000);
    const transitLayer = firestore
      .list(`${W}/stockCostLayers`)
      .find((layer) => layer.data.locationId === transit);
    expect(transitLayer?.data).toMatchObject({ qtyRemaining: 3, costRemainingCents: 30000 });
  });

  it("avisa (no bloquea) si el precio a punto queda bajo el costo", async () => {
    const { unitId } = await seedStock();
    const { response, body } = await send(
      "primo",
      transferBody(unitId, {
        lines: [
          {
            productId: "laptop",
            condition: "good",
            qty: 1,
            unitIds: [unitId],
            branchPriceCents: 400000,
          },
        ],
      }),
    );
    expect(response.status).toBe(201);
    expect(body.warnings).toEqual(["“Laptop HP” va a un precio por debajo de su costo."]);
  });

  it("no envía más de lo que hay; operaciones, el punto y otra bodega no asignan", async () => {
    const { unitId } = await seedStock();
    const tooMany = await send(
      "primo",
      transferBody(unitId, {
        lines: [{ productId: "cable", condition: "good", qty: 9, branchPriceCents: 1 }],
      }),
    );
    expect(tooMany.response.status).toBe(409);
    for (const uid of ["ops", "tiaops", "hector"]) {
      expect((await send(uid, transferBody(unitId))).response.status).toBe(403);
    }
    expect(stockQty("cable__good__main")).toBe(5);
    expect(ledger()).toEqual([]);
  });

  it("consignación no carga; pago por adelantado carga y abona", async () => {
    const { unitId } = await seedStock();
    await send("primo", transferBody(unitId, { paymentMode: "consignment" }));
    expect(ledger()).toEqual([]);
    await send(
      "primo",
      transferBody(unitId, {
        paymentMode: "prepaid",
        lines: [{ productId: "cable", condition: "good", qty: 2, branchPriceCents: 30000 }],
      }),
    );
    expect(ledger().map((entry) => [entry.type, entry.amountCents])).toEqual([
      ["charge", 60000],
      ["payment", 60000],
    ]);
  });

  it("un borrador se edita, se envía después y sólo un borrador se cancela", async () => {
    const { unitId } = await seedStock();
    const draft = await saveTransfer(
      post("/api/transfers", "primo", { transfer: transferBody(unitId), send: false }),
    );
    const { transferId } = await draft.json();
    expect(stockQty("cable__good__main")).toBe(5);
    expect(ledger()).toEqual([]);
    const sent = await send(
      "primo",
      transferBody(unitId, { paymentMode: "consignment" }),
      transferId,
    );
    expect(sent.response.status).toBe(200);
    expect(sent.body.folio).toBe("AS-0001");
    const cancel = await cancelTransfer(
      post(`/api/transfers/${transferId}/cancel`, "primo", {}),
      params({ transferId }),
    );
    expect(cancel.status).toBe(409);
  });
});

describe("recibir y devolver", () => {
  it("lo recibe el punto destino, no otro punto ni la principal", async () => {
    const { unitId } = await seedStock();
    const { body } = await send("primo", transferBody(unitId));
    expect((await doReceive("papasops", body.transferId)).status).toBe(403);
    expect((await doReceive("primo", body.transferId)).status).toBe(403);
    expect((await doReceive("vendedor", body.transferId)).status).toBe(403);
    expect((await doReceive("tiaops", body.transferId)).status).toBe(200);
    expect(stockQty("cable__good__tia")).toBe(3);
    expect(stockQty(`cable__good__transit:${body.transferId}`)).toBe(0);
    expect(firestore.raw(`${W}/units/${unitId}`)).toMatchObject({
      status: "in_stock",
      locationId: "tia",
    });
    expect(firestore.raw(`${W}/transfers/${body.transferId}`)?.status).toBe("received");
    expect((await doReceive("tiaops", body.transferId)).status).toBe(409);
  });

  it("devolución parcial reintegra stock y revierte el cargo; la total cierra la asignación", async () => {
    const { unitId } = await seedStock();
    const { body } = await send("primo", transferBody(unitId));
    await doReceive("tiaops", body.transferId);
    const [cableLine, laptopLine] = transferLines(body.transferId);
    const partial = await doReturn("tiaops", body.transferId, [
      { lineId: cableLine.lineId, qty: 1 },
      { lineId: laptopLine.lineId, unitIds: [unitId] },
    ]);
    expect(partial.status).toBe(200);
    expect((await partial.json()).amountCents).toBe(628000);
    expect(stockQty("cable__good__tia")).toBe(2);
    expect(stockQty("cable__good__main")).toBe(3);
    expect(firestore.raw(`${W}/units/${unitId}`)).toMatchObject({
      status: "in_stock",
      locationId: "main",
    });
    expect(ledger().map((entry) => [entry.type, entry.amountCents])).toEqual([
      ["charge", 684000],
      ["adjustment", -628000],
    ]);
    const tooMany = await doReturn("tiaops", body.transferId, [
      { lineId: cableLine.lineId, qty: 3 },
    ]);
    expect(tooMany.status).toBe(409);
    const fromMain = await doReturn("vendedor", body.transferId, [
      { lineId: cableLine.lineId, qty: 2 },
    ]);
    expect(fromMain.status).toBe(403);
    await doReturn("tiaops", body.transferId, [{ lineId: cableLine.lineId, qty: 2 }]);
    expect(firestore.raw(`${W}/transfers/${body.transferId}`)?.status).toBe("returned");
    expect(stockQty("cable__good__main")).toBe(5);
    const balance = ledger().reduce((sum, entry) => sum + Number(entry.amountCents), 0);
    expect(balance).toBe(0);
  });

  it("rechazar lo que viene en camino lo regresa a la principal (sólo el punto)", async () => {
    const { unitId } = await seedStock();
    const { body } = await send("primo", transferBody(unitId, { paymentMode: "consignment" }));
    const [cableLine] = transferLines(body.transferId);
    expect(
      (await doReturn("primo", body.transferId, [{ lineId: cableLine.lineId, qty: 3 }])).status,
    ).toBe(403);
    const response = await doReturn("tiaops", body.transferId, [
      { lineId: cableLine.lineId, qty: 3 },
    ]);
    expect(response.status).toBe(200);
    expect(stockQty("cable__good__main")).toBe(5);
    expect(stockQty(`cable__good__transit:${body.transferId}`)).toBe(0);
    // Lo que queda (la laptop) se recibe después.
    expect((await doReceive("tiaops", body.transferId)).status).toBe(200);
    expect(stockQty("laptop__good__tia")).toBe(1);
    expect(stockQty("cable__good__tia")).toBe(0);
    expect(ledger()).toEqual([]);
  });

  it("otro punto no devuelve una asignación ajena", async () => {
    const { unitId } = await seedStock();
    const { body } = await send("primo", transferBody(unitId));
    const [cableLine] = transferLines(body.transferId);
    expect(
      (await doReturn("papasops", body.transferId, [{ lineId: cableLine.lineId, qty: 1 }])).status,
    ).toBe(403);
  });
});

describe("solicitudes de punto (Fase 11)", () => {
  function seedRequest(id: string, extra: Record<string, unknown> = {}) {
    firestore.seed(`${W}/branchRequests/${id}`, {
      branchId: "tia",
      branchName: "Tía",
      type: "restock",
      lines: [{ productId: "cable", productName: "Cable", condition: "good", qty: 3 }],
      text: null,
      status: "open",
      answer: null,
      transferId: null,
      createdBy: "tiaops",
      createdAt: 1,
      ...extra,
    });
  }

  function getAvailability(uid: string, workspaceId = WID) {
    return availability(
      authedRequest(`http://localhost/api/inventory/availability?workspaceId=${workspaceId}`, {
        uid,
        method: "GET",
      }),
    );
  }

  it("el punto ve qué hay en la principal, sin costos ni precios; otra bodega no", async () => {
    await seedStock();
    const response = await getAvailability("tiaops");
    expect(response.status).toBe(200);
    const { items } = await response.json();
    expect(items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ productId: "cable", condition: "good", qty: 5 }),
        expect.objectContaining({ productId: "laptop", condition: "good", qty: 1 }),
      ]),
    );
    expect(JSON.stringify(items)).not.toMatch(/Cents/);
    expect((await getAvailability("hector")).status).toBe(403);
  });

  it("surtir con asignación marca la solicitud como surtida al enviar, no en borrador", async () => {
    const { unitId } = await seedStock();
    seedRequest("r1");
    const draft = await saveTransfer(
      post("/api/transfers", "vendedor", {
        transfer: transferBody(unitId, { requestId: "r1" }),
        send: false,
      }),
    );
    expect(draft.status).toBe(201);
    const { transferId } = await draft.json();
    expect(firestore.raw(`${W}/branchRequests/r1`)?.status).toBe("open");
    expect(firestore.raw(`${W}/transfers/${transferId}`)?.requestId).toBe("r1");
    const sent = await send("vendedor", transferBody(unitId), transferId);
    expect(sent.response.status).toBe(200);
    expect(firestore.raw(`${W}/branchRequests/r1`)).toMatchObject({
      status: "fulfilled",
      transferId,
    });
  });

  it("no surte una solicitud de otro punto, ya surtida o que se dijo que no", async () => {
    const { unitId } = await seedStock();
    seedRequest("otro", { branchId: "papas" });
    seedRequest("no", { status: "declined", answer: "No hay" });
    seedRequest("ya", { status: "fulfilled", transferId: "t-viejo" });
    seedRequest("pregunta", { type: "ask", lines: [], text: "¿Hay fundas?" });
    for (const requestId of ["otro", "no", "ya", "pregunta"]) {
      const { response } = await send("primo", transferBody(unitId, { requestId }));
      expect(response.status).toBeGreaterThanOrEqual(400);
    }
    expect((await send("primo", transferBody(unitId, { requestId: "nada" }))).response.status).toBe(
      404,
    );
    expect(stockQty("cable__good__main")).toBe(5);
  });
});
