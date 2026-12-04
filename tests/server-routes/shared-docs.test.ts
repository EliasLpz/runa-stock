// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authedRequest, createFakeAdminAuth, FakeAdminFirestore } from "./fake-admin";

/**
 * Fase 20 · enlace público a la nota y la cotización (D-20.2, D-20.3) y registro de envíos
 * (D-20.6): lo pide quien vende en la ubicación del documento, es idempotente, una cotización en
 * borrador no se comparte, revocar es del admin y deja de abrir, y otra bodega no lo ve.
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

const { POST: share } = await import("@/app/api/shared-docs/route");
const { POST: revoke } = await import("@/app/api/shared-docs/revoke/route");
const { POST: log } = await import("@/app/api/share-log/route");
const { loadSharedDoc } = await import("@/entities/shared-doc/server");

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

function call(
  route: (request: Request) => Promise<Response>,
  path: string,
  uid: string,
  body: Record<string, unknown>,
) {
  return route(
    authedRequest(`http://localhost${path}`, { uid, body: { workspaceId: WID, ...body } }),
  );
}

async function tokenFor(uid: string, kind: string, docId: string) {
  const response = await call(share, "/api/shared-docs", uid, { kind, docId });
  return { status: response.status, token: ((await response.json()) as { token?: string }).token };
}

beforeEach(() => {
  firestore = new FakeAdminFirestore();
  state.firestore = firestore;
  for (const uid of [WID, "primo", "vendedor", "tiaadmin", "tiaventas", "ajeno"]) {
    firestore.seed(`users/${uid}`, { roles: [], status: "active", displayName: uid });
  }
  firestore.seed(W, { status: "active", name: "Charly", ownerId: WID, username: "cdr" });
  firestore.seed("workspaces/ajeno", { status: "active", name: "Ajeno", ownerId: "ajeno" });
  firestore.seed(`${W}/members/primo`, member({ main: "admin" }));
  firestore.seed(`${W}/members/vendedor`, member({ main: "ventas" }));
  firestore.seed(`${W}/members/tiaadmin`, member({ tia: "admin" }));
  firestore.seed(`${W}/members/tiaventas`, member({ tia: "ventas" }));
  firestore.seed(`${W}/branches/tia`, { name: "Tía", status: "active", archivedAt: null });
  firestore.seed(`${W}/sales/v1`, { locationId: "tia", status: "completed", folio: "V-0001" });
  firestore.seed(`${W}/sales/v2`, { locationId: "main", status: "completed", folio: "V-0002" });
  firestore.seed(`${W}/quotations/borrador`, { locationId: "main", status: "draft" });
  firestore.seed(`${W}/quotations/emitida`, { locationId: "main", status: "sent" });
  firestore.seed(`${W}/tickets/t1`, { locationId: "tia", status: "new" });
});

describe("enlace al documento", () => {
  it("lo pide quien vende en esa ubicación y es el mismo cada vez", async () => {
    expect((await tokenFor("primo", "sale", "v1")).status).toBe(403);
    expect((await tokenFor("ajeno", "sale", "v1")).status).toBe(403);
    const first = await tokenFor("tiaventas", "sale", "v1");
    expect(first.status).toBe(200);
    expect(first.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect((await tokenFor(WID, "sale", "v1")).token).toBe(first.token);
    expect(firestore.raw(`${W}/sales/v1`)?.shareToken).toBe(first.token);
    expect(firestore.raw(`sharedDocs/${first.token}`)).toMatchObject({
      workspaceId: WID,
      kind: "sale",
      docId: "v1",
      locationId: "tia",
      revokedAt: null,
    });
  });

  it("una cotización en borrador no se comparte; emitida sí", async () => {
    expect((await tokenFor("vendedor", "quotation", "borrador")).status).toBe(409);
    expect((await tokenFor("vendedor", "quotation", "emitida")).status).toBe(200);
    expect((await tokenFor("vendedor", "sale", "nada")).status).toBe(404);
  });

  it("revoca sólo el admin; el enlace deja de abrir y el siguiente es otro", async () => {
    const { token } = await tokenFor("vendedor", "sale", "v2");
    const db = state.firestore as never;
    expect(await loadSharedDoc(db, token!, WID)).toMatchObject({ kind: "sale", docId: "v2" });
    // Otra bodega (otro slug) no lo abre aunque tenga el token.
    expect(await loadSharedDoc(db, token!, "ajeno")).toBeNull();
    expect(
      (await call(revoke, "/api/shared-docs/revoke", "vendedor", { kind: "sale", docId: "v2" }))
        .status,
    ).toBe(403);
    expect(
      (await call(revoke, "/api/shared-docs/revoke", "primo", { kind: "sale", docId: "v2" }))
        .status,
    ).toBe(200);
    expect(firestore.raw(`${W}/sales/v2`)?.shareToken).toBeNull();
    expect(await loadSharedDoc(db, token!, WID)).toBeNull();
    const next = await tokenFor("vendedor", "sale", "v2");
    expect(next.token).not.toBe(token);
  });

  it("una bodega suspendida no enseña nada", async () => {
    const { token } = await tokenFor("vendedor", "sale", "v2");
    firestore.seed(W, { status: "suspended", name: "Charly", ownerId: WID, username: "cdr" });
    expect(await loadSharedDoc(state.firestore as never, token!, WID)).toBeNull();
  });
});

describe("registro de envíos", () => {
  it("guarda los últimos 10 con quién y qué", async () => {
    for (let i = 0; i < 12; i += 1) {
      const response = await call(log, "/api/share-log", "tiaventas", {
        kind: "ticket",
        docId: "t1",
        messageKind: "ticket",
      });
      expect(response.status).toBe(200);
    }
    const entries = firestore.raw(`${W}/tickets/t1`)?.shareLog as Array<Record<string, unknown>>;
    expect(entries).toHaveLength(10);
    expect(entries[0]).toMatchObject({
      byName: "tiaventas",
      messageKind: "ticket",
      channel: "link",
    });
  });

  it("la principal no anota en lo de un punto y el tipo debe existir", async () => {
    expect(
      (
        await call(log, "/api/share-log", "vendedor", {
          kind: "sale",
          docId: "v1",
          messageKind: "sale",
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await call(log, "/api/share-log", "tiaventas", {
          kind: "sale",
          docId: "v1",
          messageKind: "spam",
        })
      ).status,
    ).toBe(400);
  });
});
