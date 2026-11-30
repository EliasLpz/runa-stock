// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeAdminAuth, FakeAdminFirestore } from "./fake-admin";

/**
 * Fase 2 (F2-7) · correos al cliente de la tienda. Sólo si dejó correo; al pedir, al estar listo y
 * si se cancela (decisión de Elias); una sola vez por momento; nunca para pedidos viejos. La ruta
 * de avisos es pública: lo que se prueba es que no se puede usar para mandar correos de más.
 */
const WID = "charly";
const W = `workspaces/${WID}`;

const state = vi.hoisted(() => ({ firestore: null as unknown }));

vi.mock("@/shared/api/firebase-admin", () => ({
  getAdminFirestore: () => state.firestore,
  getAdminAuth: () => createFakeAdminAuth({}),
  getAdminMessaging: () => null,
}));

const { POST: notify } = await import("@/app/api/push/notify/route");

let firestore: FakeAdminFirestore;
const fetchMock = vi.fn();

function call(event: string, id = "t1") {
  return notify(
    new Request("http://localhost/api/push/notify", {
      method: "POST",
      body: JSON.stringify({ workspaceId: WID, event, id }),
      headers: { "Content-Type": "application/json" },
    }),
  );
}

function seedTicket(extra: Record<string, unknown> = {}) {
  firestore.seed(`${W}/tickets/t1`, {
    storefrontId: `${WID}__main`,
    locationId: "main",
    status: "new",
    customerName: "Lupita Hernández",
    customerPhone: "5512345678",
    customerEmail: "lupita@correo.mx",
    note: null,
    lines: [{ productId: "p1", name: "Cable", qty: 2, priceCents: 8900, condition: "good" }],
    totalCents: 17800,
    createdAt: Date.now(),
    ...extra,
  });
}

function sentTo(): string[] {
  return fetchMock.mock.calls.map(
    (call) => (JSON.parse(String((call[1] as RequestInit).body)) as { to: string[] }).to[0] ?? "",
  );
}

beforeEach(() => {
  firestore = new FakeAdminFirestore();
  state.firestore = firestore;
  firestore.seed(W, { ownerId: WID, status: "active", username: "cdr", name: "CDR" });
  firestore.seed(`storefronts/${WID}__main`, { title: "CDR Centro", whatsapp: "5511112222" });
  firestore.seed(`${W}/pdfSettings/main`, { email: "ventas@cdr.mx" });
  fetchMock.mockReset();
  fetchMock.mockImplementation(() => Promise.resolve(Response.json({ id: "re_1" })));
  vi.stubGlobal("fetch", fetchMock);
  process.env.RESEND_API_KEY = "re_test";
  process.env.NEXT_PUBLIC_APP_URL = "https://stock.runaforge.app";
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete process.env.RESEND_API_KEY;
});

describe("correo del pedido de la tienda", () => {
  it("al pedir le manda el registro, a nombre de la tienda y con Reply-To de la bodega, una vez", async () => {
    seedTicket();
    await call("ticket");
    await call("ticket");
    expect(sentTo()).toEqual(["lupita@correo.mx"]);
    const body = JSON.parse(String((fetchMock.mock.calls[0]?.[1] as RequestInit).body));
    expect(body).toMatchObject({
      from: '"CDR Centro vía Runa Stock" <stock@runaforge.app>',
      reply_to: "ventas@cdr.mx",
      subject: "Recibimos tu pedido T-T1 · CDR Centro",
    });
    expect(body.html).toContain("https://stock.runaforge.app/cdr/pedido/t1");
    expect(body.text).toContain("2 × Cable");
    expect(firestore.raw(`${W}/emailLog/ticket-recibido__t1`)).toMatchObject({ status: "sent" });
  });

  it("1.1.6 · el pedido de un punto contesta al correo del punto; sin él, al de la bodega", async () => {
    firestore.seed(`storefronts/${WID}__norte`, { title: "CDR Norte" });
    firestore.seed(`${W}/pdfSettings/norte`, { email: "norte@cdr.mx", phone: null });
    seedTicket({ locationId: "norte" });
    await call("ticket");
    const body = JSON.parse(String((fetchMock.mock.calls[0]?.[1] as RequestInit).body));
    expect(body).toMatchObject({
      from: '"CDR Norte vía Runa Stock" <stock@runaforge.app>',
      reply_to: "norte@cdr.mx",
    });

    firestore.seed(`${W}/pdfSettings/norte`, { email: null, phone: "771" });
    firestore.seed(`${W}/tickets/t2`, {
      ...firestore.raw(`${W}/tickets/t1`),
      status: "ready",
      updatedAt: Date.now(),
    });
    await call("ticket-status", "t2");
    const second = JSON.parse(String((fetchMock.mock.calls[1]?.[1] as RequestInit).body));
    expect(second.reply_to).toBe("ventas@cdr.mx");
  });

  it("sin correo no manda nada", async () => {
    seedTicket({ customerEmail: undefined });
    await call("ticket");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("no despierta un pedido viejo", async () => {
    seedTicket({ createdAt: Date.now() - 60 * 60 * 1000 });
    await call("ticket");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("listo y cancelado avisan una vez; preparando y entregado no", async () => {
    seedTicket({ status: "in_progress", updatedAt: Date.now() });
    await call("ticket-status");
    expect(fetchMock).not.toHaveBeenCalled();

    seedTicket({ status: "ready", updatedAt: Date.now() });
    await call("ticket-status");
    await call("ticket-status");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String((fetchMock.mock.calls[0]?.[1] as RequestInit).body)).subject).toBe(
      "Tu pedido T-T1 está listo · CDR Centro",
    );

    seedTicket({ status: "delivered", updatedAt: Date.now() });
    await call("ticket-status");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    seedTicket({ status: "cancelled", updatedAt: Date.now() });
    await call("ticket-status");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("el aviso de estado no sale si el cambio es viejo", async () => {
    seedTicket({ status: "ready", updatedAt: Date.now() - 60 * 60 * 1000 });
    await call("ticket-status");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
