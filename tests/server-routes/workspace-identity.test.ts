// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authedRequest, createFakeAdminAuth, FakeAdminFirestore } from "./fake-admin";

/**
 * Ajustes 5 · nombre y enlace de la bodega: el dueño los cambia una vez y todo lo que los copia se
 * mueve junto; el enlace viejo queda como alias suyo. El super admin renombra sin gastar el cambio
 * o se lo repone.
 */
const WID = "charly";

const state = vi.hoisted(() => ({ firestore: null as unknown }));

vi.mock("@/shared/api/firebase-admin", () => ({
  getAdminFirestore: () => state.firestore,
  getAdminAuth: () => createFakeAdminAuth({}),
  getAdminStorageBucket: () => null,
  getStorageBucketName: () => "test-bucket",
}));

const { POST: rename } = await import("@/app/api/workspace/identity/route");
const { POST: adminIdentity } = await import("@/app/api/admin/workspaces/[wid]/identity/route");

let firestore: FakeAdminFirestore;

function own(uid: string, body: Record<string, unknown>) {
  return rename(
    authedRequest("http://localhost/api/workspace/identity", {
      uid,
      body: { workspaceId: WID, ...body },
    }),
  );
}

function admin(uid: string, body: Record<string, unknown>) {
  return adminIdentity(
    authedRequest(`http://localhost/api/admin/workspaces/${WID}/identity`, { uid, body }),
    { params: Promise.resolve({ wid: WID }) } as never,
  );
}

beforeEach(() => {
  firestore = new FakeAdminFirestore();
  state.firestore = firestore;
  firestore.seed("users/charly", { username: "charly-lopez", status: "active", roles: [] });
  firestore.seed("users/tia", {
    username: "tia",
    status: "active",
    roles: [],
    memberships: [
      { workspaceId: WID, workspaceName: "Charly Lopez", workspaceUsername: "charly-lopez" },
      { workspaceId: "otra", workspaceName: "Otra", workspaceUsername: "otra" },
    ],
  });
  firestore.seed("users/elias", { username: "elias", status: "active", roles: ["admin"] });
  firestore.seed("users/hector", { username: "hector", status: "active", roles: [] });
  firestore.seed(`workspaces/${WID}`, {
    workspaceId: WID,
    ownerId: WID,
    name: "Charly Lopez",
    username: "charly-lopez",
    status: "active",
  });
  firestore.seed(`workspaces/${WID}/members/tia`, { access: { tia: "ventas" } });
  firestore.seed("usernames/charly-lopez", { username: "charly-lopez", ownerId: WID });
  firestore.seed("usernames/hector", { username: "hector", ownerId: "hector" });
  firestore.seed(`storefronts/${WID}__main`, { workspaceId: WID, workspaceSlug: "charly-lopez" });
});

describe("nombre y enlace de la bodega", () => {
  it("el dueño los cambia una vez y se mueven todas las copias", async () => {
    expect((await own("tia", { name: "CDR", username: "cdr" })).status).toBe(403);
    expect((await own(WID, { name: "CDR", username: "hector" })).status).toBe(409);
    expect((await own(WID, { name: "CDR", username: "ad" })).status).toBe(400);

    const response = await own(WID, { name: "CDR", username: "CDR" });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ name: "CDR", username: "cdr" });
    expect(firestore.raw(`workspaces/${WID}`)).toMatchObject({
      name: "CDR",
      username: "cdr",
      identityChangeCount: 1,
    });
    expect(firestore.raw("usernames/cdr")).toMatchObject({ ownerId: WID, aliasOf: null });
    // El viejo no se libera: sigue siendo de la bodega y apunta al nuevo.
    expect(firestore.raw("usernames/charly-lopez")).toMatchObject({
      ownerId: WID,
      aliasOf: "cdr",
    });
    expect(firestore.raw("users/charly")?.username).toBe("cdr");
    expect(firestore.raw(`storefronts/${WID}__main`)?.workspaceSlug).toBe("cdr");
    expect(firestore.raw("users/tia")?.memberships).toEqual([
      { workspaceId: WID, workspaceName: "CDR", workspaceUsername: "cdr" },
      { workspaceId: "otra", workspaceName: "Otra", workspaceUsername: "otra" },
    ]);

    // Ya usó su cambio.
    expect((await own(WID, { name: "CDR 2", username: "cdr-2" })).status).toBe(409);
  });

  it("el super admin renombra sin gastar el cambio y se lo repone", async () => {
    expect((await admin(WID, { name: "X", username: "equis" })).status).toBe(403);
    expect((await admin("elias", { name: "CDR", username: "cdr" })).status).toBe(200);
    expect(firestore.raw(`workspaces/${WID}`)).toMatchObject({
      username: "cdr",
      identityChangeCount: 0,
    });
    // Volver a un alias propio vale.
    expect((await own(WID, { name: "Charly", username: "charly-lopez" })).status).toBe(200);
    expect(firestore.raw("usernames/cdr")?.aliasOf).toBe("charly-lopez");
    expect(firestore.raw("usernames/charly-lopez")?.aliasOf).toBeNull();
    expect((await own(WID, { name: "Otra vez", username: "otra-vez" })).status).toBe(409);

    expect((await admin("elias", { resetChangeCount: true })).status).toBe(200);
    expect(firestore.raw(`workspaces/${WID}`)?.identityChangeCount).toBe(0);
    expect((await own(WID, { name: "Otra vez", username: "otra-vez" })).status).toBe(200);
  });
});
