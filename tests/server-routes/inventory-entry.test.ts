// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authedRequest, createFakeAdminAuth, FakeAdminFirestore } from "./fake-admin";

/**
 * Ajustes 2 · entrada de inventario directa: la mercancía que ya está en la bodega entra a la
 * principal sin capturar ni recibir una orden de compra. Por dentro, una orden que nace, se recibe
 * completa y se cierra.
 */
const WID = "bodega";
const W = `workspaces/${WID}`;

const state = vi.hoisted(() => ({ firestore: null as unknown }));

vi.mock("@/shared/api/firebase-admin", () => ({
  getAdminFirestore: () => state.firestore,
  getAdminAuth: () => createFakeAdminAuth({}),
  getAdminStorageBucket: () => null,
  getStorageBucketName: () => "test-bucket",
}));

const { POST: entry } = await import("@/app/api/inventory/entry/route");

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

async function send(uid: string, lines: unknown[], notes = "") {
  const response = await entry(
    authedRequest("http://localhost/api/inventory/entry", {
      uid,
      body: { workspaceId: WID, lines, notes },
    }),
  );
  return { response, body: await response.json() };
}

beforeEach(() => {
  firestore = new FakeAdminFirestore();
  state.firestore = firestore;
  for (const uid of [WID, "admin", "ops"]) {
    firestore.seed(`users/${uid}`, { roles: [], status: "active", displayName: uid });
  }
  firestore.seed(W, { status: "active", name: "Bodega", ownerId: WID });
  firestore.seed(`${W}/members/admin`, member({ main: "admin" }));
  firestore.seed(`${W}/members/ops`, member({ main: "operaciones" }));
  firestore.seed(`${W}/products/laptop`, product("Laptop", { serialized: true }));
  firestore.seed(`${W}/products/cable`, product("Cable"));
});

describe("entrada de inventario", () => {
  it("entra a la principal con costo, folio y la orden cerrada", async () => {
    const { response, body } = await send("admin", [
      { productId: "cable", condition: "good", qty: 4, unitCostCents: 5000 },
      { productId: "laptop", condition: "detail", serials: ["SN-1", "SN-2"], unitCostCents: null },
    ]);
    expect(response.status).toBe(201);
    expect(body.pieces).toBe(6);
    expect(body.warnings).toHaveLength(1);
    expect(firestore.raw(`${W}/stock/cable__good__main`)?.qty).toBe(4);
    expect(firestore.raw(`${W}/stock/laptop__detail__main`)?.qty).toBe(2);
    expect(firestore.raw(`${W}/productCosts/cable`)?.avgCostCents).toBe(5000);
    const order = firestore.raw(`${W}/purchaseOrders/${body.orderId}`);
    expect(order).toMatchObject({ status: "closed", origin: "entry", folio: "OC-0001" });
    expect(firestore.raw(`${W}/serialIndex/SN-1`)).toBeTruthy();
  });

  it("valida todo antes de escribir: una serie repetida no deja nada a medias", async () => {
    await send("admin", [{ productId: "laptop", condition: "good", serials: ["SN-1"] }]);
    const { response } = await send("admin", [
      { productId: "cable", condition: "good", qty: 3 },
      { productId: "laptop", condition: "good", serials: ["SN-9", "SN-1"] },
    ]);
    expect(response.status).toBe(409);
    expect(firestore.raw(`${W}/stock/cable__good__main`)).toBeUndefined();
    expect(firestore.raw(`${W}/counters/purchaseOrders`)?.next).toBe(2);
  });

  it("un producto por unidad exige series; sólo el admin da entradas", async () => {
    expect(
      (await send("admin", [{ productId: "laptop", condition: "good", qty: 2 }])).response.status,
    ).toBe(400);
    expect(
      (await send("ops", [{ productId: "cable", condition: "good", qty: 1 }])).response.status,
    ).toBe(403);
  });
});
