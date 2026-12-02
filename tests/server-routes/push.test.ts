// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeAdminAuth, FakeAdminFirestore } from "./fake-admin";

/**
 * Ajustes 3 · notificaciones push. El pedido de la tienda llega a admin y ventas de su ubicación,
 * una sola vez, y la ruta pública no despierta pedidos viejos.
 */
const WID = "charly";
const W = `workspaces/${WID}`;

const state = vi.hoisted(() => ({
  firestore: null as unknown,
  sent: [] as Array<{ tokens: string[]; data: Record<string, string> }>,
}));

vi.mock("@/shared/api/firebase-admin", () => ({
  getAdminFirestore: () => state.firestore,
  getAdminAuth: () => createFakeAdminAuth({}),
  getAdminMessaging: () => ({
    sendEachForMulticast: async (message: { tokens: string[]; data: Record<string, string> }) => {
      state.sent.push(message);
      return {
        successCount: message.tokens.length,
        responses: message.tokens.map(() => ({ success: true })),
      };
    },
  }),
}));

const { POST: notify } = await import("@/app/api/push/notify/route");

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

function call(body: unknown) {
  return notify(
    new Request("http://localhost/api/push/notify", {
      method: "POST",
      body: JSON.stringify(body),
      headers: { "Content-Type": "application/json" },
    }),
  );
}

beforeEach(() => {
  firestore = new FakeAdminFirestore();
  state.firestore = firestore;
  state.sent = [];
  firestore.seed(W, { ownerId: WID, status: "active", username: "charly", name: "Charly" });
  firestore.seed(`${W}/branches/tia`, { name: "Punto Tía" });
  firestore.seed(`${W}/members/vende`, member({ tia: "ventas" }));
  firestore.seed(`${W}/members/opera`, member({ tia: "operaciones" }));
  firestore.seed(`${W}/members/principal`, member({ main: "ventas" }));
  firestore.seed(`users/${WID}`, { pushTokens: ["token-dueno"] });
  firestore.seed("users/vende", { pushTokens: ["token-vende"] });
  firestore.seed("users/opera", { pushTokens: ["token-opera"] });
  firestore.seed("users/principal", { pushTokens: ["token-principal"] });
});

describe("POST /api/push/notify", () => {
  it("avisa del pedido a admin y ventas de su ubicación, una sola vez", async () => {
    firestore.seed(`${W}/tickets/t1`, {
      locationId: "tia",
      status: "new",
      customerName: "Ana",
      lines: [{ qty: 2 }],
      totalCents: 50000,
      createdAt: Date.now(),
    });
    await call({ workspaceId: WID, event: "ticket", id: "t1" });
    await call({ workspaceId: WID, event: "ticket", id: "t1" });
    expect(state.sent).toHaveLength(1);
    expect(state.sent[0].tokens.sort()).toEqual(["token-dueno", "token-vende"]);
    expect(state.sent[0].data.url).toBe("/charly/tickets");
    expect(state.sent[0].data.body).toContain("Ana · 2 piezas");
    expect(state.sent[0].data.body).toContain("Punto Tía");
  });

  it("Fase 19: quien tiene Tickets apagado en su cuenta no recibe el aviso", async () => {
    firestore.seed("users/vende", { pushTokens: ["token-vende"], blockedModules: ["tickets"] });
    firestore.seed(`${W}/tickets/t2`, {
      locationId: "tia",
      status: "new",
      customerName: "Ana",
      lines: [{ qty: 1 }],
      totalCents: 100,
      createdAt: Date.now(),
    });
    await call({ workspaceId: WID, event: "ticket", id: "t2" });
    expect(state.sent).toHaveLength(1);
    expect(state.sent[0].tokens).toEqual(["token-dueno"]);
  });

  it("no despierta un pedido viejo", async () => {
    firestore.seed(`${W}/tickets/viejo`, {
      locationId: "tia",
      status: "new",
      customerName: "Ana",
      lines: [],
      totalCents: 0,
      createdAt: Date.now() - 60 * 60 * 1000,
    });
    await call({ workspaceId: WID, event: "ticket", id: "viejo" });
    expect(state.sent).toHaveLength(0);
  });

  it("la solicitud del punto llega a admin y ventas de la principal, no a quien la hizo", async () => {
    firestore.seed(`${W}/branchRequests/r1`, {
      branchId: "tia",
      branchName: "Punto Tía",
      type: "restock",
      lines: [{ qty: 3 }],
      status: "open",
      createdBy: "vende",
      createdAt: Date.now(),
    });
    await call({ workspaceId: WID, event: "request", id: "r1" });
    expect(state.sent[0].tokens.sort()).toEqual(["token-dueno", "token-principal"]);
    expect(state.sent[0].data.title).toBe("Solicitud de Punto Tía");
  });
});
