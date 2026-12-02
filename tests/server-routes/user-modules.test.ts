// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authedRequest, createFakeAdminAuth, FakeAdminFirestore } from "./fake-admin";

/** Fase 19 · `POST /api/admin/users/{uid}/modules`: sólo super admin apaga módulos a una cuenta. */

const ADMIN = "elias";
const DUENO = "charly";

const state = vi.hoisted(() => ({ firestore: null as unknown }));

vi.mock("@/shared/api/firebase-admin", () => ({
  getAdminFirestore: () => state.firestore,
  getAdminAuth: () => createFakeAdminAuth({}),
  getAdminStorageBucket: () => null,
  getStorageBucketName: () => "test-bucket",
}));

const { POST } = await import("@/app/api/admin/users/[uid]/modules/route");

let firestore: FakeAdminFirestore;
const params = (uid: string) => ({ params: Promise.resolve({ uid }) }) as never;
const url = (uid: string) => `http://localhost/api/admin/users/${uid}/modules`;

beforeEach(() => {
  firestore = new FakeAdminFirestore();
  state.firestore = firestore;
  firestore.seed(`users/${ADMIN}`, { roles: ["admin"], status: "active" });
  firestore.seed(`users/${DUENO}`, { roles: [], status: "active" });
});

describe("POST /api/admin/users/{uid}/modules", () => {
  it("una cuenta que no es super admin recibe 403 (ni sobre sí misma) y no escribe", async () => {
    const response = await POST(
      authedRequest(url(DUENO), { uid: DUENO, body: { blockedModules: [] } }),
      params(DUENO),
    );
    expect(response.status).toBe(403);
    expect(firestore.writtenPaths).toEqual([]);
  });

  it("el super admin apaga módulos, guarda el motivo y sella quién y cuándo", async () => {
    const response = await POST(
      authedRequest(url(DUENO), {
        uid: ADMIN,
        body: { blockedModules: ["quotations", "sales"], note: " Revisando cotizaciones " },
      }),
      params(DUENO),
    );
    expect(response.status).toBe(200);
    const user = firestore.raw(`users/${DUENO}`);
    expect(user?.blockedModules).toEqual(["sales", "quotations"]);
    expect(user?.blockedModulesNote).toBe("Revisando cotizaciones");
    expect(user?.blockedModulesUpdatedBy).toBe(ADMIN);
    expect(typeof user?.blockedModulesUpdatedAt).toBe("number");
  });

  it("puede apagarse todo a sí mismo (cuenta sólo de super admin) y volver a abrirlo", async () => {
    const all = [
      "dashboard",
      "sales",
      "quotations",
      "tickets",
      "catalog",
      "purchaseOrders",
      "inventoryGlobal",
      "repairs",
      "assignments",
      "locationInventory",
      "requests",
      "ledger",
      "reports",
      "customers",
      "suppliers",
      "branches",
      "team",
      "storefront",
      "settings",
    ];
    let response = await POST(
      authedRequest(url(ADMIN), { uid: ADMIN, body: { blockedModules: all } }),
      params(ADMIN),
    );
    expect(response.status).toBe(200);
    expect(firestore.raw(`users/${ADMIN}`)?.blockedModules).toHaveLength(all.length);

    response = await POST(
      authedRequest(url(ADMIN), { uid: ADMIN, body: { blockedModules: [], note: "x" } }),
      params(ADMIN),
    );
    expect(response.status).toBe(200);
    expect(firestore.raw(`users/${ADMIN}`)?.blockedModules).toEqual([]);
    // Sin módulos apagados no queda motivo colgado.
    expect(firestore.raw(`users/${ADMIN}`)?.blockedModulesNote).toBeNull();
  });

  it("rechaza módulos que no existen o que no se apagan (payments) sin escribir", async () => {
    for (const blockedModules of [["ventas"], ["payments"]]) {
      const response = await POST(
        authedRequest(url(DUENO), { uid: ADMIN, body: { blockedModules } }),
        params(DUENO),
      );
      expect(response.status).toBe(400);
    }
    expect(firestore.writtenPaths).toEqual([]);
  });

  it("cuenta inexistente: 404", async () => {
    const response = await POST(
      authedRequest(url("nadie"), { uid: ADMIN, body: { blockedModules: [] } }),
      params("nadie"),
    );
    expect(response.status).toBe(404);
  });
});
