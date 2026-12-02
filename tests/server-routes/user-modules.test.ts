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
const { GET: availability } = await import("@/app/api/inventory/availability/route");

const MIEMBRO = "ana";

function getAvailability(uid: string) {
  return availability(
    authedRequest(`http://localhost/api/inventory/availability?workspaceId=${DUENO}`, {
      uid,
      method: "GET",
    }),
  );
}

let firestore: FakeAdminFirestore;
const params = (uid: string) => ({ params: Promise.resolve({ uid }) }) as never;
const url = (uid: string) => `http://localhost/api/admin/users/${uid}/modules`;

beforeEach(() => {
  firestore = new FakeAdminFirestore();
  state.firestore = firestore;
  firestore.seed(`users/${ADMIN}`, { roles: ["admin"], status: "active" });
  firestore.seed(`users/${DUENO}`, { roles: [], status: "active" });
  firestore.seed(`users/${MIEMBRO}`, { roles: [], status: "active" });
  firestore.seed(`workspaces/${DUENO}`, { status: "active", name: "Charly", ownerId: DUENO });
  firestore.seed(`workspaces/${DUENO}/members/${MIEMBRO}`, {
    status: "active",
    access: { main: "ventas" },
    suspendedLocations: [],
  });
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

describe("las rutas respetan los módulos apagados a la cuenta (19.3)", () => {
  it("403 para esa cuenta; las demás de la misma bodega siguen igual", async () => {
    expect((await getAvailability(DUENO)).status).toBe(200);
    expect((await getAvailability(MIEMBRO)).status).toBe(200);
    firestore.seed(`users/${DUENO}`, { roles: [], status: "active", blockedModules: ["requests"] });
    const blocked = await getAvailability(DUENO);
    expect(blocked.status).toBe(403);
    expect(await blocked.json()).toMatchObject({ code: "module-blocked" });
    expect((await getAvailability(MIEMBRO)).status).toBe(200);
  });

  it("apagar otro módulo no estorba", async () => {
    firestore.seed(`users/${DUENO}`, { roles: [], status: "active", blockedModules: ["sales"] });
    expect((await getAvailability(DUENO)).status).toBe(200);
  });

  it("la bandera manda primero: apagada responde 404 aunque la cuenta también lo tenga apagado", async () => {
    firestore.seed("appConfig/featureFlags", { enableBranchRequests: false });
    firestore.seed(`users/${DUENO}`, { roles: [], status: "active", blockedModules: ["requests"] });
    expect((await getAvailability(DUENO)).status).toBe(404);
  });
});
