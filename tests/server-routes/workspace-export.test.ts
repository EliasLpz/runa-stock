// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authedRequest, createFakeAdminAuth, FakeAdminFirestore } from "./fake-admin";

/** Ajustes 9 · exportar la bodega: sólo dueño, admin de la principal o super admin; sin ids. */
const WID = "charly";
const W = `workspaces/${WID}`;

const state = vi.hoisted(() => ({ firestore: null as unknown }));

vi.mock("@/shared/api/firebase-admin", () => ({
  getAdminFirestore: () => state.firestore,
  getAdminAuth: () => createFakeAdminAuth({}),
  getAdminStorageBucket: () => null,
  getStorageBucketName: () => "test-bucket",
}));

const { GET } = await import("@/app/api/workspace/export/route");

let firestore: FakeAdminFirestore;

function member(access: Record<string, string>) {
  return {
    uid: "x",
    email: "x@example.com",
    displayName: "Primo",
    status: "active",
    access,
    locationIds: Object.keys(access),
    workspaceStatus: "active",
    suspendedLocations: [],
  };
}

function download(uid: string, workspaceId = WID) {
  return GET(
    authedRequest(`http://localhost/api/workspace/export?workspaceId=${workspaceId}`, {
      method: "GET",
      uid,
    }),
  );
}

beforeEach(() => {
  firestore = new FakeAdminFirestore();
  state.firestore = firestore;
  for (const uid of [WID, "primo", "vendedor", "tiaadmin"]) {
    firestore.seed(`users/${uid}`, { roles: [], status: "active", displayName: uid });
  }
  firestore.seed(W, {
    workspaceId: WID,
    ownerId: WID,
    status: "suspended",
    name: "Charly",
    username: "cdr",
    seedProfile: "x",
    createdAt: Date.UTC(2026, 10, 1, 18),
  });
  firestore.seed(`${W}/members/primo`, member({ main: "admin" }));
  firestore.seed(`${W}/members/vendedor`, member({ main: "ventas" }));
  firestore.seed(`${W}/members/tiaadmin`, member({ tia: "admin" }));
  firestore.seed(`${W}/branches/tia`, { name: "Punto Tía", status: "active" });
  firestore.seed(`${W}/people/prov-zx81`, { name: "Mayorista", supplier: true });
  firestore.seed(`${W}/products/prod-9f2a`, {
    name: "Cable USB-C",
    supplierId: "prov-zx81",
    publicPriceCents: 12000,
    serialized: false,
    createdBy: WID,
  });
  firestore.seed(`${W}/productCosts/prod-9f2a`, { avgCostCents: 4050 });
  firestore.seed(`${W}/stock/prod-9f2a__good__tia`, {
    productId: "prod-9f2a",
    condition: "good",
    locationId: "tia",
    qty: 3,
  });
  firestore.seed(`${W}/sales/venta-7c1d`, {
    folio: "V-0001",
    locationId: "tia",
    status: "completed",
    soldBy: "vendedor",
    soldByName: "Vendedor",
    createdAt: Date.UTC(2026, 10, 2, 18),
    lines: [
      {
        lineId: "l-1",
        productId: "prod-9f2a",
        productName: "Cable USB-C",
        condition: "good",
        qty: 2,
        unitIds: ["unidad-1"],
        unitPriceCents: 15050,
        consumption: [{ transferId: "tr-1", branchPriceCents: 9000 }],
      },
    ],
    totalCents: 30100,
    paidCents: 30100,
    payments: [{ at: Date.UTC(2026, 10, 2, 18), amountCents: 30100, method: "cash" }],
  });
  firestore.seed(`${W}/stockMovements/mov-1`, {
    type: "transfer_receive",
    productId: "prod-9f2a",
    qty: 3,
    from: "transit:tr-1",
    to: "tia",
    actorUid: "primo",
    actorName: "Primo",
    at: Date.UTC(2026, 10, 2, 17),
  });
});

describe("exportar la bodega", () => {
  it("dueño, admin de la principal y super admin; ventas y el admin de un punto no", async () => {
    expect((await download(WID)).status).toBe(200);
    expect((await download("primo")).status).toBe(200);
    expect((await download("vendedor")).status).toBe(403);
    expect((await download("tiaadmin")).status).toBe(403);
    expect((await download("nadie", "otra")).status).toBe(404);
  });

  it("sale en español, con nombres en vez de ids y el dinero en pesos", async () => {
    const data = await (await download(WID)).json();
    expect(data.dueno).toEqual({ nombre: WID });
    expect(data.bodega).toEqual({ nombre: "Charly", enlace: "cdr", alta: "2026-11-01 12:00" });
    expect(data.productos[0]).toMatchObject({
      nombre: "Cable USB-C",
      proveedor: "Mayorista",
      precioPublico: 120,
      costoPromedio: 40.5,
      rastreo: "Por cantidad",
    });
    expect(data.existencias).toEqual([
      { producto: "Cable USB-C", lugar: "Punto Tía", calidad: "Bueno", piezas: 3 },
    ]);
    expect(data.ventas[0]).toMatchObject({
      folio: "V-0001",
      lugar: "Punto Tía",
      vendio: "Vendedor",
      total: 301,
      lineas: [{ producto: "Cable USB-C", calidad: "Bueno", piezas: 2, precio: 150.5 }],
    });
    expect(data.movimientosDeInventario[0]).toMatchObject({ de: "En camino", a: "Punto Tía" });
  });

  it("no deja ids internos, uids ni campos técnicos", async () => {
    const body = await (await download(WID)).text();
    for (const leak of [
      "prod-9f2a",
      "prov-zx81",
      "venta-7c1d",
      "unidad-1",
      "tr-1",
      "mov-1",
      "seedProfile",
      "workspaces/",
      "Cents",
      "productId",
      "locationId",
      "actorUid",
      'soldBy"',
      '"primo"',
      '"vendedor"',
    ]) {
      expect(body, leak).not.toContain(leak);
    }
  });
});
