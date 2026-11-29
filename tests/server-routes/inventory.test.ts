// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authedRequest, createFakeAdminAuth, FakeAdminFirestore } from "./fake-admin";

/**
 * Fase 4 · órdenes de compra, recepción y prorrateo por servidor (D-4.1 a D-4.4). Bodega de
 * Charly: el primo es admin de la principal, "ops" recibe en la principal, "tiaops" es
 * operaciones del punto "tia". Más la bodega de Héctor para el caso cross-tenant.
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
const { PATCH: updateOrder } = await import("@/app/api/inventory/purchase-orders/[orderId]/route");
const { POST: receive } = await import("@/app/api/inventory/receive/route");
const { POST: closeBundle } =
  await import("@/app/api/inventory/purchase-orders/[orderId]/close-bundle/route");
const { POST: closeOrder } =
  await import("@/app/api/inventory/purchase-orders/[orderId]/close/route");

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

const ORDER = {
  supplierId: "steren",
  purchasedAt: 1,
  totalPaidCents: 750000,
  lines: [
    { kind: "bundle", label: "Caja de garantías", bundleTotalCents: 300000 },
    { kind: "item", productId: "laptop", qty: 1, unitCostCents: 450000 },
  ],
};

function params<T>(value: T) {
  return { params: Promise.resolve(value) } as never;
}

async function create(uid = "primo", workspaceId = WID, order: unknown = ORDER) {
  const response = await createOrder(
    authedRequest("http://localhost/api/inventory/purchase-orders", {
      uid,
      body: { workspaceId, order },
    }),
  );
  return { response, body: await response.json() };
}

function lines(orderId: string) {
  return firestore.raw(`${W}/purchaseOrders/${orderId}`)?.lines as Array<Record<string, unknown>>;
}

function doReceive(uid: string, body: Record<string, unknown>, workspaceId = WID) {
  return receive(
    authedRequest("http://localhost/api/inventory/receive", {
      uid,
      body: { workspaceId, condition: "good", ...body },
    }),
  );
}

function doCloseBundle(uid: string, orderId: string, lineId: string) {
  return closeBundle(
    authedRequest(`http://localhost/api/inventory/purchase-orders/${orderId}/close-bundle`, {
      uid,
      body: { workspaceId: WID, lineId },
    }),
    params({ orderId }),
  );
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
  firestore.seed(`${W}/products/laptop`, product("Laptop HP", { serialized: true }));
  firestore.seed(`${W}/products/cable`, product("Cable", { publicPriceCents: 10000 }));
  firestore.seed(`${W}/products/bocina`, product("Bocina", { publicPriceCents: 70000 }));
  firestore.seed(`${W}/products/roto`, product("Audífono", { publicPriceCents: 50000 }));
});

describe("órdenes de compra", () => {
  it("el admin crea una orden mixta con folio y espejo sin costos", async () => {
    const { response, body } = await create();
    expect(response.status).toBe(201);
    expect(body.folio).toBe("OC-0001");
    expect(body.warnings).toEqual([]);
    const view = firestore.raw(`${W}/purchaseOrderViews/${body.orderId}`);
    expect(view).not.toHaveProperty("totalPaidCents");
    expect((view?.lines as Array<Record<string, unknown>>)[1]).not.toHaveProperty("unitCostCents");
    expect((await create()).body.folio).toBe("OC-0002");
  });

  it("sólo el admin de la principal crea órdenes", async () => {
    expect((await create("ops")).response.status).toBe(403);
    expect((await create("vendedor")).response.status).toBe(403);
    expect((await create("hector")).response.status).toBe(403);
  });

  it("avisa si lo pagado no cuadra con las líneas", async () => {
    const { body } = await create("primo", WID, { ...ORDER, totalPaidCents: 700000 });
    expect(body.warnings[0]).toMatch(/no cuadra/);
  });

  it("no se quita una línea que ya tiene piezas", async () => {
    const { body } = await create();
    const laptopLine = lines(body.orderId)[1];
    await doReceive("ops", { orderId: body.orderId, lineId: laptopLine.lineId, serial: "5CD1" });
    const response = await updateOrder(
      authedRequest(`http://localhost/api/inventory/purchase-orders/${body.orderId}`, {
        method: "PATCH",
        uid: "primo",
        body: { workspaceId: WID, order: { ...ORDER, lines: [ORDER.lines[0]] } },
      }),
      params({ orderId: body.orderId }),
    );
    expect(response.status).toBe(409);
  });
});

describe("recepción", () => {
  it("operaciones recibe una laptop por serie; cuenta en stock y en el costo promedio", async () => {
    const { body } = await create();
    const line = lines(body.orderId)[1];
    const response = await doReceive("ops", {
      orderId: body.orderId,
      lineId: line.lineId,
      serial: "5CD1234",
    });
    expect(response.status).toBe(201);
    const result = await response.json();
    expect(result.unitId).toBeTruthy();
    expect(firestore.raw(`${W}/stock/laptop__good__main`)?.qty).toBe(1);
    expect(firestore.raw(`${W}/unitCosts/${result.unitId}`)?.costCents).toBe(450000);
    expect(firestore.raw(`${W}/productCosts/laptop`)?.avgCostCents).toBe(450000);
    expect(firestore.raw(`${W}/products/laptop`)?.hasStock).toBe(true);
    expect(firestore.raw(`${W}/purchaseOrders/${body.orderId}`)?.status).toBe("receiving");
  });

  it("una serie duplicada se rechaza sin tocar el stock", async () => {
    const { body } = await create();
    const line = lines(body.orderId)[1];
    await doReceive("ops", { orderId: body.orderId, lineId: line.lineId, serial: "DUP" });
    const again = await doReceive("ops", {
      orderId: body.orderId,
      lineId: line.lineId,
      serial: "DUP",
    });
    expect(again.status).toBe(409);
    expect(firestore.raw(`${W}/stock/laptop__good__main`)?.qty).toBe(1);
  });

  it("un serializado exige serie", async () => {
    const { body } = await create();
    const line = lines(body.orderId)[1];
    expect((await doReceive("ops", { orderId: body.orderId, lineId: line.lineId })).status).toBe(
      400,
    );
  });

  it("operaciones de un punto no recibe en la principal; tampoco otra bodega", async () => {
    const { body } = await create();
    const line = lines(body.orderId)[1];
    const input = { orderId: body.orderId, lineId: line.lineId, serial: "X" };
    expect((await doReceive("tiaops", input)).status).toBe(403);
    expect((await doReceive("vendedor", input)).status).toBe(403);
    expect((await doReceive("hector", input)).status).toBe(403);
    // Héctor en su propia bodega no encuentra la orden de Charly.
    expect((await doReceive("hector", input, "hector")).status).toBe(404);
    expect(firestore.touchedUnder(WID).some((path) => path.includes("stock/"))).toBe(false);
  });

  it("en una línea item la pieza debe ser del producto de la línea", async () => {
    const { body } = await create();
    const line = lines(body.orderId)[1];
    const response = await doReceive("ops", {
      orderId: body.orderId,
      lineId: line.lineId,
      productId: "cable",
    });
    expect(response.status).toBe(409);
  });
});

describe("prorrateo de caja surtida", () => {
  async function receiveBox() {
    const { body } = await create();
    const box = lines(body.orderId)[0];
    const base = { orderId: body.orderId, lineId: box.lineId };
    await doReceive("ops", { ...base, productId: "cable", qty: 3 });
    await doReceive("ops", { ...base, productId: "bocina" });
    await doReceive("ops", { ...base, productId: "roto", condition: "scrap" });
    return { orderId: body.orderId as string, lineId: box.lineId as string };
  }

  it("reparte el total por precio público, merma a $0, y actualiza el costo promedio", async () => {
    const { orderId, lineId } = await receiveBox();
    const response = await doCloseBundle("primo", orderId, lineId);
    expect(response.status).toBe(200);
    const result = await response.json();
    const byProduct = Object.fromEntries(
      result.pieces.map((piece: { productId: string; costCents: number }) => [
        piece.productId,
        piece.costCents,
      ]),
    );
    expect(byProduct).toEqual({ cable: 90000, bocina: 210000, roto: 0 });
    expect(result.scrapPieces).toBe(1);
    expect(firestore.raw(`${W}/productCosts/cable`)?.avgCostCents).toBe(30000);
    expect(firestore.raw(`${W}/productCosts/roto`)).toBeUndefined();
    expect(lines(orderId)[0].allocation).toBe("allocated");
  });

  it("recibir otra pieza reabre la caja y volver a cerrarla deja cost_adjust", async () => {
    const { orderId, lineId } = await receiveBox();
    await doCloseBundle("primo", orderId, lineId);
    await doReceive("ops", { orderId, lineId, productId: "cable" });
    expect(lines(orderId)[0].allocation).toBe("open");
    const result = await (await doCloseBundle("primo", orderId, lineId)).json();
    expect(result.reallocated).toBe(true);
    // 4 cables (400) + bocina (700) = 1100 → cables 4/11 de 3000
    const cable = result.pieces.find((piece: { productId: string }) => piece.productId === "cable");
    expect(cable.qty).toBe(4);
    expect(firestore.raw(`${W}/productCosts/cable`)?.costedQty).toBe(4);
    const movements = new Set(
      firestore.writtenPaths.filter((path) => path.includes("stockMovements/")),
    );
    expect(movements.size).toBe(5); // 4 recepciones + 1 ajuste
  });

  it("operaciones no prorratea (asigna costos)", async () => {
    const { orderId, lineId } = await receiveBox();
    expect((await doCloseBundle("ops", orderId, lineId)).status).toBe(403);
  });

  it("la orden no se cierra con cajas sin prorratear", async () => {
    const { orderId, lineId } = await receiveBox();
    const close = () =>
      closeOrder(
        authedRequest(`http://localhost/api/inventory/purchase-orders/${orderId}/close`, {
          uid: "primo",
          body: { workspaceId: WID },
        }),
        params({ orderId }),
      );
    expect((await close()).status).toBe(409);
    await doCloseBundle("primo", orderId, lineId);
    const closed = await close();
    expect(closed.status).toBe(200);
    expect((await closed.json()).warnings.join(" ")).toMatch(/sin recibir/);
    expect(firestore.raw(`${W}/purchaseOrders/${orderId}`)?.status).toBe("closed");
    const late = await doReceive("ops", { orderId, lineId, productId: "cable" });
    expect(late.status).toBe(409);
  });
});
