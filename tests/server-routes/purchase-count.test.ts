// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authedRequest, createFakeAdminAuth, FakeAdminFirestore } from "./fake-admin";

/**
 * Ajustes 4 · contar primero, revisar a tu ritmo: lo contado queda "por revisar" en la orden,
 * fuera del inventario; clasificarlo lo mete al inventario y se puede deshacer mientras la orden
 * siga abierta y las piezas sigan intactas.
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
const { POST: countRoute } =
  await import("@/app/api/inventory/purchase-orders/[orderId]/count/route");
const { POST: classifyRoute } =
  await import("@/app/api/inventory/purchase-orders/[orderId]/classify/route");
const { POST: unclassifyRoute } =
  await import("@/app/api/inventory/purchase-orders/[orderId]/unclassify/route");
const { POST: closeBundle } =
  await import("@/app/api/inventory/purchase-orders/[orderId]/close-bundle/route");
const { POST: closeOrder } =
  await import("@/app/api/inventory/purchase-orders/[orderId]/close/route");
const { POST: lineCostRoute } =
  await import("@/app/api/inventory/purchase-orders/[orderId]/line-cost/route");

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

type Line = {
  lineId: string;
  pending: Array<{ productId: string; qty: number }>;
  classified: unknown[];
  receivedQty: number;
};

function lines(orderId: string) {
  return firestore.raw(`${W}/purchaseOrders/${orderId}`)?.lines as Line[];
}

type Route = (request: Request, context: never) => Promise<Response>;

function call(route: Route, name: string, uid: string, orderId: string, body: unknown) {
  return (route as Route)(
    authedRequest(`http://localhost/api/inventory/purchase-orders/${orderId}/${name}`, {
      uid,
      body: { workspaceId: WID, ...(body as object) },
    }),
    params({ orderId }),
  );
}

const count = (uid: string, orderId: string, body: unknown) =>
  call(countRoute as Route, "count", uid, orderId, body);
const classify = (uid: string, orderId: string, body: unknown) =>
  call(classifyRoute as Route, "classify", uid, orderId, body);
const unclassify = (uid: string, orderId: string, body: unknown) =>
  call(unclassifyRoute as Route, "unclassify", uid, orderId, body);

function stockQty(id: string) {
  return Number(firestore.raw(`${W}/stock/${id}`)?.qty ?? 0);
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

describe("contar y clasificar", () => {
  it("lo contado no entra al inventario; operaciones cuenta, ventas no", async () => {
    const { body } = await create();
    const bundle = lines(body.orderId)[0];
    expect(
      (await count("vendedor", body.orderId, { lineId: bundle.lineId, productId: "cable", qty: 5 }))
        .status,
    ).toBe(403);
    expect(
      (await count("ops", body.orderId, { lineId: bundle.lineId, productId: "cable", qty: 5 }))
        .status,
    ).toBe(200);
    expect(
      (await count("ops", body.orderId, { lineId: bundle.lineId, productId: "laptop", qty: 2 }))
        .status,
    ).toBe(200);
    expect(lines(body.orderId)[0].pending).toEqual([
      { productId: "cable", qty: 5 },
      { productId: "laptop", qty: 2 },
    ]);
    expect(stockQty("cable__good__main")).toBe(0);
    expect(firestore.raw(`${W}/purchaseOrders/${body.orderId}`)?.status).toBe("receiving");
    // Corregir el conteo es sólo cambiar el número.
    await count("ops", body.orderId, { lineId: bundle.lineId, productId: "cable", qty: 4 });
    expect(lines(body.orderId)[0].pending).toEqual([
      { productId: "cable", qty: 4 },
      { productId: "laptop", qty: 2 },
    ]);
    // Cada escaneo suma uno sin pisar lo que otro contó.
    await count("ops", body.orderId, { lineId: bundle.lineId, productId: "cable", delta: 1 });
    expect(lines(body.orderId)[0].pending[0]).toEqual({ productId: "cable", qty: 5 });
    await count("ops", body.orderId, { lineId: bundle.lineId, productId: "cable", qty: 4 });
    // Una línea de pieza sólo cuenta su producto.
    const item = lines(body.orderId)[1];
    expect(
      (await count("ops", body.orderId, { lineId: item.lineId, productId: "cable", qty: 1 }))
        .status,
    ).toBe(409);
  });

  it("varios cuentan a la vez: se suma y queda quién contó (Ajustes 10)", async () => {
    const { body } = await create();
    const bundle = lines(body.orderId)[0];
    const at = { lineId: bundle.lineId, productId: "cable" };
    await count("ops", body.orderId, { ...at, delta: 1 });
    await count("primo", body.orderId, { ...at, delta: 1 });
    await count("ops", body.orderId, { ...at, delta: 1 });
    // Primo escribe 3 a mano cuando veía 1: manda la diferencia (+2), no pisa a ops.
    await count("primo", body.orderId, { ...at, delta: 2 });
    // Un ajuste absoluto también se apunta por lo que cambió de verdad.
    await count("ops", body.orderId, { ...at, qty: 4 });
    const line = lines(body.orderId)[0] as Line & {
      countedBy: Array<{ productId: string; uid: string; name: string | null; qty: number }>;
    };
    expect(line.pending).toEqual([{ productId: "cable", qty: 4 }]);
    expect(line.countedBy).toEqual([
      { productId: "cable", uid: "ops", name: "ops", qty: 1 },
      { productId: "cable", uid: "primo", name: "primo", qty: 3 },
    ]);
    // Clasificar no borra la historia del conteo; el espejo sin costos también la trae.
    await classify("ops", body.orderId, { ...at, groups: [{ condition: "good", qty: 4 }] });
    expect((lines(body.orderId)[0] as typeof line).countedBy).toHaveLength(2);
    const view = firestore.raw(`${W}/purchaseOrderViews/${body.orderId}`)?.lines as Array<{
      countedBy: unknown[];
    }>;
    expect(view[0].countedBy).toHaveLength(2);
  });

  it("clasificar mete al inventario lo contado, por cantidad o con serie", async () => {
    const { body } = await create();
    const bundle = lines(body.orderId)[0];
    await count("ops", body.orderId, { lineId: bundle.lineId, productId: "cable", qty: 5 });
    await count("ops", body.orderId, { lineId: bundle.lineId, productId: "laptop", qty: 1 });
    const tooMany = await classify("ops", body.orderId, {
      lineId: bundle.lineId,
      productId: "cable",
      groups: [{ condition: "good", qty: 6 }],
    });
    expect(tooMany.status).toBe(409);
    const ok = await classify("ops", body.orderId, {
      lineId: bundle.lineId,
      productId: "cable",
      groups: [
        { condition: "good", qty: 3 },
        { condition: "scrap", qty: 1 },
      ],
    });
    expect(ok.status).toBe(200);
    expect(stockQty("cable__good__main")).toBe(3);
    expect(stockQty("cable__scrap__main")).toBe(1);
    const noSerial = await classify("ops", body.orderId, {
      lineId: bundle.lineId,
      productId: "laptop",
      groups: [{ condition: "good", qty: 1 }],
    });
    expect(noSerial.status).toBe(400);
    const laptop = await classify("ops", body.orderId, {
      lineId: bundle.lineId,
      productId: "laptop",
      units: [{ condition: "parts", serial: "abc-1" }],
    });
    expect(laptop.status).toBe(200);
    expect(stockQty("laptop__parts__main")).toBe(1);
    const line = lines(body.orderId)[0];
    expect(line.pending).toEqual([{ productId: "cable", qty: 1 }]);
    expect(line.receivedQty).toBe(5);
    expect(line.classified).toEqual([
      { productId: "cable", condition: "good", qty: 3 },
      { productId: "cable", condition: "scrap", qty: 1 },
      { productId: "laptop", condition: "parts", qty: 1 },
    ]);
  });

  it("el admin corrige el costo de la línea al recibir; entra con el nuevo", async () => {
    const { body } = await create();
    const item = lines(body.orderId)[1];
    const setCost = (uid: string, lineId: string, unitCostCents: number) =>
      call(lineCostRoute as Route, "line-cost", uid, body.orderId, { lineId, unitCostCents });
    expect((await setCost("ops", item.lineId, 400000)).status).toBe(403);
    expect((await setCost("primo", lines(body.orderId)[0].lineId, 400000)).status).toBe(409);
    expect((await setCost("primo", item.lineId, 420000)).status).toBe(200);
    const order = firestore.raw(`${W}/purchaseOrders/${body.orderId}`);
    expect((order?.lines as Array<{ unitCostCents: number | null }>)[1]?.unitCostCents).toBe(
      420000,
    );
    // La vista de operaciones sigue sin costos.
    const view = firestore.raw(`${W}/purchaseOrderViews/${body.orderId}`);
    expect((view?.lines as Array<Record<string, unknown>>)[1]).not.toHaveProperty("unitCostCents");
    await count("ops", body.orderId, { lineId: item.lineId, productId: "laptop", qty: 1 });
    const laptop = await classify("ops", body.orderId, {
      lineId: item.lineId,
      productId: "laptop",
      units: [{ condition: "good", serial: "hp-1" }],
    });
    expect(laptop.status).toBe(200);
    expect(firestore.raw(`${W}/productCosts/laptop`)?.avgCostCents).toBe(420000);
  });

  it("no cierra ni prorratea con piezas por revisar", async () => {
    const { body } = await create();
    const [bundle, item] = lines(body.orderId);
    await count("ops", body.orderId, { lineId: bundle.lineId, productId: "cable", qty: 2 });
    await classify("ops", body.orderId, {
      lineId: bundle.lineId,
      productId: "cable",
      groups: [{ condition: "good", qty: 1 }],
    });
    expect((await doCloseBundle("primo", body.orderId, bundle.lineId)).status).toBe(409);
    await count("ops", body.orderId, { lineId: bundle.lineId, productId: "cable", qty: 0 });
    expect((await doCloseBundle("primo", body.orderId, bundle.lineId)).status).toBe(200);
    await count("ops", body.orderId, { lineId: item.lineId, productId: "laptop", qty: 1 });
    const close = () =>
      closeOrder(
        authedRequest(`http://localhost/api/inventory/purchase-orders/${body.orderId}/close`, {
          uid: "primo",
          body: { workspaceId: WID },
        }),
        params({ orderId: body.orderId }),
      );
    expect((await close()).status).toBe(409);
    await classify("ops", body.orderId, {
      lineId: item.lineId,
      productId: "laptop",
      units: [{ condition: "good", serial: "sn-9" }],
    });
    expect((await close()).status).toBe(200);
  });

  it("deshacer regresa a por revisar y revierte stock y costo promedio", async () => {
    const order = {
      supplierId: null,
      purchasedAt: 1,
      totalPaidCents: 50000,
      lines: [{ kind: "item", productId: "cable", qty: 5, unitCostCents: 10000 }],
    };
    const { body } = await create("primo", WID, order);
    const [line] = lines(body.orderId);
    await count("ops", body.orderId, { lineId: line.lineId, productId: "cable", qty: 5 });
    await classify("ops", body.orderId, {
      lineId: line.lineId,
      productId: "cable",
      groups: [{ condition: "good", qty: 5 }],
    });
    expect(firestore.raw(`${W}/productCosts/cable`)).toMatchObject({
      costedQty: 5,
      avgCostCents: 10000,
    });
    const tooMany = await unclassify("ops", body.orderId, {
      lineId: line.lineId,
      productId: "cable",
      condition: "good",
      qty: 6,
    });
    expect(tooMany.status).toBe(409);
    const undo = await unclassify("ops", body.orderId, {
      lineId: line.lineId,
      productId: "cable",
      condition: "good",
      qty: 2,
    });
    expect(undo.status).toBe(200);
    expect(stockQty("cable__good__main")).toBe(3);
    expect(firestore.raw(`${W}/productCosts/cable`)).toMatchObject({
      costedQty: 3,
      costedTotalCents: 30000,
    });
    const after = lines(body.orderId)[0];
    expect(after.pending).toEqual([{ productId: "cable", qty: 2 }]);
    expect(after.receivedQty).toBe(3);
    expect(after.classified).toEqual([{ productId: "cable", condition: "good", qty: 3 }]);
    const layer = firestore.raw(
      `${W}/stockCostLayers/${body.orderId}__${line.lineId}__cable__good`,
    );
    expect(layer).toMatchObject({ qtyReceived: 3, qtyRemaining: 3, totalCostCents: 30000 });
  });
});
