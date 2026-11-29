// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authedRequest, createFakeAdminAuth, FakeAdminFirestore } from "./fake-admin";

/**
 * Fase 3 · códigos de barras por servidor (D-3.3). Bodega de Charly: "ops" es operaciones en la
 * principal, "vendedor" es ventas en la principal, la mamá vende en el punto "papas".
 */
const WID = "charly";

const state = vi.hoisted(() => ({ firestore: null as unknown }));

vi.mock("@/shared/api/firebase-admin", () => ({
  getAdminFirestore: () => state.firestore,
  getAdminAuth: () => createFakeAdminAuth({}),
  getAdminStorageBucket: () => null,
  getStorageBucketName: () => "test-bucket",
}));

const { POST: barcodes } = await import("@/app/api/catalog/barcodes/route");
const { GET: lookup } = await import("@/app/api/catalog/lookup/route");

let firestore: FakeAdminFirestore;
const URL_BARCODES = "http://localhost/api/catalog/barcodes";

function product(name: string, extra: Record<string, unknown> = {}) {
  return {
    name,
    brand: null,
    model: null,
    category: null,
    barcodes: [],
    supplierId: null,
    images: [],
    publicPriceCents: 10000,
    serialized: false,
    notes: null,
    createdAt: 1,
    archivedAt: null,
    ...extra,
  };
}

function member(access: Record<string, string>) {
  return {
    status: "active",
    access,
    locationIds: Object.keys(access),
    workspaceStatus: "active",
    suspendedLocations: [],
  };
}

function assign(uid: string, productId: string, code: string, action = "assign") {
  return barcodes(
    authedRequest(URL_BARCODES, { uid, body: { workspaceId: WID, productId, code, action } }),
  );
}

beforeEach(() => {
  firestore = new FakeAdminFirestore();
  state.firestore = firestore;
  for (const uid of [WID, "ops", "vendedor", "mama", "extrano"]) {
    firestore.seed(`users/${uid}`, { roles: [], status: "active", memberships: [] });
  }
  firestore.seed(`workspaces/${WID}`, { status: "active", name: "Charly", ownerId: WID });
  firestore.seed(`workspaces/${WID}/members/ops`, member({ main: "operaciones" }));
  firestore.seed(`workspaces/${WID}/members/vendedor`, member({ main: "ventas" }));
  firestore.seed(`workspaces/${WID}/members/mama`, member({ papas: "ventas" }));
  firestore.seed(`workspaces/${WID}/products/cable`, product("Cable USB-C"));
  firestore.seed(`workspaces/${WID}/products/mouse`, product("Mouse"));
  firestore.seed(`workspaces/${WID}/productPricing/cable`, { directPriceCents: 15000 });
});

describe("POST /api/catalog/barcodes", () => {
  it("asigna un código y lo registra en el índice", async () => {
    const response = await assign("ops", "cable", "7501234567890");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ barcodes: ["7501234567890"], changed: true });
    expect(firestore.raw(`workspaces/${WID}/barcodeIndex/7501234567890`)?.productId).toBe("cable");
  });

  it("rechaza un código que ya es de otro producto, sin tocar nada", async () => {
    await assign("ops", "cable", "7501");
    const before = firestore.writtenPaths.length;
    const response = await assign(WID, "mouse", "7501");
    expect(response.status).toBe(409);
    expect((await response.json()).productName).toBe("Cable USB-C");
    expect(firestore.writtenPaths.length).toBe(before);
    expect(firestore.raw(`workspaces/${WID}/products/mouse`)?.barcodes).toEqual([]);
  });

  it("asignar dos veces el mismo código al mismo producto no duplica", async () => {
    await assign("ops", "cable", "7501");
    const response = await assign("ops", "cable", "7501");
    expect(await response.json()).toEqual({ barcodes: ["7501"], changed: false });
  });

  it("liberar quita el código y el índice; después otro producto lo puede tomar", async () => {
    await assign("ops", "cable", "7501");
    const released = await assign("ops", "cable", "7501", "release");
    expect(await released.json()).toEqual({ barcodes: [], changed: true });
    expect(firestore.raw(`workspaces/${WID}/barcodeIndex/7501`)).toBeUndefined();
    expect((await assign("ops", "mouse", "7501")).status).toBe(200);
  });

  it("un índice huérfano (el producto ya no trae el código) se reclama", async () => {
    firestore.seed(`workspaces/${WID}/barcodeIndex/9999`, { productId: "fantasma" });
    expect((await assign("ops", "mouse", "9999")).status).toBe(200);
  });

  it("sólo admin u operaciones de la principal", async () => {
    expect((await assign("vendedor", "cable", "1")).status).toBe(403);
    expect((await assign("mama", "cable", "1")).status).toBe(403);
    expect((await assign("extrano", "cable", "1")).status).toBe(403);
  });

  it("código inválido, producto inexistente o archivado", async () => {
    expect((await assign("ops", "cable", "con espacio")).status).toBe(400);
    expect((await assign("ops", "nada", "1")).status).toBe(404);
    firestore.seed(`workspaces/${WID}/products/viejo`, product("Viejo", { archivedAt: 5 }));
    expect((await assign("ops", "viejo", "1")).status).toBe(409);
  });

  it("con la bodega suspendida no se asigna", async () => {
    firestore.seed(`workspaces/${WID}`, { status: "suspended", name: "Charly", ownerId: WID });
    expect((await assign(WID, "cable", "1")).status).toBe(409);
  });
});

describe("GET /api/catalog/lookup", () => {
  function find(uid: string, code: string) {
    return lookup(
      authedRequest(`http://localhost/api/catalog/lookup?workspaceId=${WID}&code=${code}`, {
        uid,
        method: "GET",
      }),
    );
  }

  beforeEach(async () => {
    await assign("ops", "cable", "7501");
  });

  it("el punto encuentra el producto sin el precio directo", async () => {
    const response = await find("mama", "7501");
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.product).toMatchObject({ id: "cable", name: "Cable USB-C" });
    expect(body).not.toHaveProperty("directPriceCents");
  });

  it("ventas de la principal recibe el precio directo", async () => {
    const body = await (await find("vendedor", "7501")).json();
    expect(body.directPriceCents).toBe(15000);
  });

  it("código no registrado es 404; alguien de fuera es 403", async () => {
    expect((await find("mama", "0000")).status).toBe(404);
    expect((await find("extrano", "7501")).status).toBe(403);
  });
});
