// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authedRequest, createFakeAdminAuth, FakeAdminFirestore } from "./fake-admin";

/** Fase 26 · con qué entra lo recibido: dueño o admin de la principal; no toca el resto. */
const WID = "charly";
const W = `workspaces/${WID}`;

const state = vi.hoisted(() => ({ firestore: null as unknown }));

vi.mock("@/shared/api/firebase-admin", () => ({
  getAdminFirestore: () => state.firestore,
  getAdminAuth: () => createFakeAdminAuth({}),
  getAdminStorageBucket: () => null,
  getStorageBucketName: () => "test-bucket",
}));

const { POST } = await import("@/app/api/workspace/receive-condition/route");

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

function save(uid: string, receiveCondition: unknown, workspaceId = WID) {
  return POST(
    authedRequest("http://localhost/api/workspace/receive-condition", {
      uid,
      body: { workspaceId, receiveCondition },
    }),
  );
}

beforeEach(() => {
  firestore = new FakeAdminFirestore();
  state.firestore = firestore;
  for (const uid of [WID, "primo", "vendedor", "tiaadmin", "ajeno"]) {
    firestore.seed(`users/${uid}`, { roles: [], status: "active", displayName: uid });
  }
  firestore.seed(W, {
    status: "active",
    name: "Charly",
    ownerId: WID,
    username: "cdr",
    settings: { labels: { branchSingular: "Sucursal", branchPlural: null } },
  });
  firestore.seed(`${W}/members/primo`, member({ main: "admin" }));
  firestore.seed(`${W}/members/vendedor`, member({ main: "ventas" }));
  firestore.seed(`${W}/members/tiaadmin`, member({ tia: "admin" }));
  firestore.seed("workspaces/otra", { status: "active", name: "Otra", ownerId: "ajeno" });
});

describe("Fase 26 · /api/workspace/receive-condition", () => {
  it("el dueño y el admin de la principal lo cambian sin tocar el resto de los ajustes", async () => {
    expect((await save(WID, "new")).status).toBe(200);
    expect(firestore.raw(W)?.settings).toEqual({
      labels: { branchSingular: "Sucursal", branchPlural: null },
      receiveCondition: "new",
    });
    expect((await save("primo", "good")).status).toBe(200);
    expect((firestore.raw(W)?.settings as Record<string, unknown>).receiveCondition).toBe("good");
  });

  it("ventas, el admin de un punto y alguien de otra bodega no", async () => {
    expect((await save("vendedor", "new")).status).toBe(403);
    expect((await save("tiaadmin", "new")).status).toBe(403);
    expect([403, 404]).toContain((await save("ajeno", "new")).status);
    expect(
      (firestore.raw(W)?.settings as Record<string, unknown>).receiveCondition,
    ).toBeUndefined();
  });

  it("sólo Nuevo o Bueno", async () => {
    expect((await save(WID, "detail")).status).toBe(400);
    expect((await save(WID, "in_repair")).status).toBe(400);
  });
});
