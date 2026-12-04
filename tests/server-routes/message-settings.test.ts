// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authedRequest, createFakeAdminAuth, FakeAdminFirestore } from "./fake-admin";

/**
 * Fase 20 · textos de WhatsApp por ubicación (D-20.4): los guarda el admin de esa ubicación (en
 * un punto, por acceso propio), lo vacío queda `null` (el texto de siempre) y hay tope de largo.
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

const { POST: save } = await import("@/app/api/message-settings/route");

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

function post(
  uid: string,
  locationId: string,
  messages: Record<string, unknown> = { sale: "Hola {nombre}" },
) {
  return save(
    authedRequest("http://localhost/api/message-settings", {
      uid,
      body: { workspaceId: WID, locationId, messages },
    }),
  );
}

beforeEach(() => {
  firestore = new FakeAdminFirestore();
  state.firestore = firestore;
  for (const uid of [WID, "primo", "vendedor", "tiaadmin", "tiaventas"]) {
    firestore.seed(`users/${uid}`, { roles: [], status: "active", displayName: uid });
  }
  firestore.seed(W, { status: "active", name: "Charly", ownerId: WID, username: "cdr" });
  firestore.seed(`${W}/members/primo`, member({ main: "admin" }));
  firestore.seed(`${W}/members/vendedor`, member({ main: "ventas" }));
  firestore.seed(`${W}/members/tiaadmin`, member({ tia: "admin" }));
  firestore.seed(`${W}/members/tiaventas`, member({ tia: "ventas" }));
  firestore.seed(`${W}/branches/tia`, { name: "Tía", status: "active", archivedAt: null });
});

describe("guardar mensajes", () => {
  it("en un punto sólo su admin; ni el dueño, ni la principal, ni ventas", async () => {
    expect((await post(WID, "tia")).status).toBe(403);
    expect((await post("primo", "tia")).status).toBe(403);
    expect((await post("tiaventas", "tia")).status).toBe(403);
    expect((await post("tiaadmin", "tia")).status).toBe(200);
    expect(firestore.raw(`${W}/messageSettings/tia`)).toMatchObject({
      sale: "Hola {nombre}",
      quotation: null,
      updatedByName: "tiaadmin",
    });
  });

  it("en la principal, el dueño o su admin; ventas no, ni un punto inexistente", async () => {
    expect((await post("vendedor", "main")).status).toBe(403);
    expect((await post("tiaadmin", "main")).status).toBe(403);
    expect((await post("primo", "main")).status).toBe(200);
    expect((await post(WID, "main")).status).toBe(200);
    expect((await post(WID, "fantasma")).status).toBe(403);
  });

  it("lo vacío vuelve al texto de siempre y hay tope de largo", async () => {
    expect((await post(WID, "main", { sale: "  \r\n ", ticket: " Hola\r\n{folio} " })).status).toBe(
      200,
    );
    expect(firestore.raw(`${W}/messageSettings/main`)).toMatchObject({
      sale: null,
      ticket: "Hola\n{folio}",
    });
    expect((await post(WID, "main", { sale: "x".repeat(1001) })).status).toBe(400);
  });

  it("de otra bodega no entra", async () => {
    firestore.seed("users/ajeno", { roles: [], status: "active", displayName: "ajeno" });
    expect((await post("ajeno", "main")).status).toBe(403);
  });
});
