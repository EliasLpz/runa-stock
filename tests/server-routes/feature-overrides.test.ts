// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authedRequest, createFakeAdminAuth, FakeAdminFirestore } from "./fake-admin";

/**
 * Fase 15 · banderas por bodega (D-15.1, D-15.2). Sólo el super admin las escribe; las rutas las
 * resuelven encima de la global: lo que diga la bodega gana.
 */
const ADMIN = "elias";
const WID = "charly";

const state = vi.hoisted(() => ({ firestore: null as unknown }));

vi.mock("@/shared/api/firebase-admin", () => ({
  getAdminFirestore: () => state.firestore,
  getAdminAuth: () => createFakeAdminAuth({}),
  getAdminStorageBucket: () => null,
  getStorageBucketName: () => "test-bucket",
}));

const { POST: saveOverrides } = await import("@/app/api/admin/workspaces/[wid]/features/route");
const { GET: availability } = await import("@/app/api/inventory/availability/route");

let firestore: FakeAdminFirestore;

function params<T>(value: T) {
  return { params: Promise.resolve(value) } as never;
}

function save(uid: string, overrides: Record<string, unknown>, wid = WID) {
  return saveOverrides(
    authedRequest(`http://localhost/api/admin/workspaces/${wid}/features`, {
      uid,
      body: { overrides },
    }),
    params({ wid }),
  );
}

function getAvailability(uid = WID) {
  return availability(
    authedRequest(`http://localhost/api/inventory/availability?workspaceId=${WID}`, {
      uid,
      method: "GET",
    }),
  );
}

beforeEach(() => {
  firestore = new FakeAdminFirestore();
  state.firestore = firestore;
  firestore.seed(`users/${ADMIN}`, { roles: ["admin"], status: "active" });
  firestore.seed(`users/${WID}`, { roles: [], status: "active" });
  firestore.seed(`workspaces/${WID}`, { status: "active", name: "Charly", ownerId: WID });
});

describe("POST /api/admin/workspaces/{wid}/features", () => {
  it("sólo el super admin; sin escrituras si no", async () => {
    expect((await save(WID, { enableSales: false })).status).toBe(403);
    expect(firestore.raw(`workspaces/${WID}`)?.featureOverrides).toBeUndefined();
  });

  it("fija, mezcla y regresa a la global con null", async () => {
    const first = await save(ADMIN, { enableSales: false, enableQuotations: true });
    expect(first.status).toBe(200);
    expect(firestore.raw(`workspaces/${WID}`)).toMatchObject({
      featureOverrides: { enableSales: false, enableQuotations: true },
      featureOverridesUpdatedBy: ADMIN,
    });
    await save(ADMIN, { enableSales: null });
    expect(firestore.raw(`workspaces/${WID}`)?.featureOverrides).toEqual({
      enableQuotations: true,
    });
  });

  it("no acepta la aprobación de bodegas ni llaves desconocidas; 404 sin bodega", async () => {
    expect((await save(ADMIN, { requireWorkspaceApproval: false })).status).toBe(400);
    expect((await save(ADMIN, { enableMagia: true })).status).toBe(400);
    expect((await save(ADMIN, { enableSales: "no" })).status).toBe(400);
    expect((await save(ADMIN, { enableSales: false }, "nadie")).status).toBe(404);
  });
});

describe("las rutas respetan la bandera de la bodega", () => {
  it("apagada en la bodega responde 404 aunque la global esté encendida", async () => {
    expect((await getAvailability()).status).toBe(200);
    await save(ADMIN, { enableBranchRequests: false });
    expect((await getAvailability()).status).toBe(404);
  });

  it("apagada en la global sigue apagada aunque la bodega diga encendida (D-15.4)", async () => {
    firestore.seed("appConfig/featureFlags", { enableBranchRequests: false });
    expect((await getAvailability()).status).toBe(404);
    await save(ADMIN, { enableBranchRequests: true });
    expect((await getAvailability()).status).toBe(404);
  });
});
