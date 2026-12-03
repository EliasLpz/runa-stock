// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authedRequest, createFakeAdminAuth, FakeAdminFirestore } from "./fake-admin";

/**
 * Fase 21 · cobro en mostrador con terminal Point Smart. La terminal la liga sólo el admin de la
 * ubicación (D-21.2); cobra admin o ventas de ahí (D-21.4); el pago se asienta como tarjeta por
 * "Revisar" o por el webhook, una sola vez (D-21.5, D-21.6); cancelar respeta lo que diga la orden.
 * Con el proveedor simulado (D-21.9), cuya terminal aprueba al consultarla.
 */
const WID = "charly";
const W = `workspaces/${WID}`;

const state = vi.hoisted(() => ({ firestore: null as unknown }));

vi.mock("@/shared/api/firebase-admin", () => ({
  getAdminFirestore: () => state.firestore,
  getAdminAuth: () => createFakeAdminAuth({}),
  getAdminStorageBucket: () => null,
  getStorageBucketName: () => "test-bucket",
  getAdminMessaging: () => null,
}));

const { POST: terminals } = await import("@/app/api/payments/terminals/route");
const { POST: charge } = await import("@/app/api/payments/terminal/route");
const { POST: refresh } = await import("@/app/api/payments/terminal/refresh/route");
const { POST: cancel } = await import("@/app/api/payments/terminal/cancel/route");
const { POST: webhook } = await import("@/app/api/payments/[provider]/webhook/route");
const { POST: disconnect } = await import("@/app/api/payments/[provider]/disconnect/route");
const { encodeFakePayment, encryptToken, currentTokenKey, FAKE_TERMINAL_ID } =
  await import("@/entities/payment/server");

let firestore: FakeAdminFirestore;
const params = <T>(value: T) => ({ params: Promise.resolve(value) }) as never;

function member(access: Record<string, string>) {
  return {
    status: "active",
    access,
    locationIds: Object.keys(access),
    workspaceStatus: "active",
    suspendedLocations: [],
  };
}

const post =
  (handler: (request: Request) => Promise<Response>, url: string) =>
  (uid: string, body: Record<string, unknown>) =>
    handler(authedRequest(`http://localhost${url}`, { uid, body: { workspaceId: WID, ...body } }));

const terminalAction = post(terminals, "/api/payments/terminals");
const chargeAs = post(charge, "/api/payments/terminal");
const refreshAs = post(refresh, "/api/payments/terminal/refresh");
const cancelAs = post(cancel, "/api/payments/terminal/cancel");
const SALE = { target: { kind: "sale", id: "v1" } };

function connectAccount(locationId: string) {
  const key = currentTokenKey()!;
  firestore.seed(`${W}/paymentAccounts/${locationId}`, {
    provider: "fake",
    externalUserId: "fake-collector",
    externalLabel: "vendedor.prueba@example.com",
    status: "active",
    liveMode: false,
    tokenExpiresAt: Date.now() + 100 * 24 * 60 * 60 * 1000,
    connectedBy: "tiaadmin",
    connectedAt: 1,
  });
  firestore.seed(`paymentSecrets/${WID}__${locationId}`, {
    provider: "fake",
    accessTokenEnc: encryptToken("fake-access-x", key),
    refreshTokenEnc: null,
    keyVersion: key.version,
  });
}

const sale = () => firestore.raw(`${W}/sales/v1`)!;
const pointCharge = () => sale().pointCharge as Record<string, unknown>;

async function linkFake() {
  const response = await terminalAction("tiaadmin", {
    locationId: "tia",
    action: "link",
    terminalId: FAKE_TERMINAL_ID,
  });
  expect(response.status).toBe(200);
}

beforeEach(() => {
  firestore = new FakeAdminFirestore();
  state.firestore = firestore;
  for (const uid of [WID, "primo", "tiaadmin", "tiaventas"]) {
    firestore.seed(`users/${uid}`, { roles: [], status: "active", displayName: uid });
  }
  firestore.seed("appConfig/featureFlags", { pilotEnableOnlinePayments: true });
  firestore.seed(W, {
    status: "active",
    name: "Charly",
    ownerId: WID,
    username: "cdr",
    featurePilots: ["enableOnlinePayments"],
  });
  firestore.seed(`${W}/members/primo`, member({ main: "admin" }));
  firestore.seed(`${W}/members/tiaadmin`, member({ tia: "admin" }));
  firestore.seed(`${W}/members/tiaventas`, member({ tia: "ventas" }));
  firestore.seed(`${W}/branches/tia`, { name: "Tía", status: "active", archivedAt: null });
  firestore.seed(`${W}/sales/v1`, {
    folio: "V-0001",
    locationId: "tia",
    status: "completed",
    origin: "normal",
    originId: null,
    totalCents: 50_000,
    paidCents: 10_000,
    payments: [],
    lines: [],
  });
  connectAccount("tia");
});

describe("ligar la terminal (D-21.2, D-21.3)", () => {
  it("sólo el admin del punto: ni el dueño, ni la principal, ni ventas", async () => {
    for (const uid of [WID, "primo", "tiaventas"]) {
      expect((await terminalAction(uid, { locationId: "tia", action: "list" })).status).toBe(403);
    }
    const listed = await terminalAction("tiaadmin", { locationId: "tia", action: "list" });
    expect(listed.status).toBe(200);
    const body = (await listed.json()) as { terminals: Array<{ id: string; label: string }> };
    expect(body.terminals).toEqual([
      expect.objectContaining({ id: FAKE_TERMINAL_ID, label: "Point Smart · …0001" }),
    ]);
  });

  it("liga una de la cuenta y la olvida; una ajena da 404", async () => {
    await linkFake();
    expect(firestore.raw(`${W}/paymentTerminals/tia`)).toMatchObject({
      provider: "fake",
      terminalId: FAKE_TERMINAL_ID,
      operatingMode: "PDV",
      linkedByName: "tiaadmin",
    });
    const foreign = await terminalAction("tiaadmin", {
      locationId: "tia",
      action: "link",
      terminalId: "NEWLAND_N950__OTRA",
    });
    expect(foreign.status).toBe(404);
    await terminalAction("tiaadmin", { locationId: "tia", action: "unlink" });
    expect(firestore.raw(`${W}/paymentTerminals/tia`)).toBeUndefined();
  });

  it("sin cuenta conectada no hay terminales", async () => {
    const response = await terminalAction(WID, { locationId: "main", action: "list" });
    expect(response.status).toBe(409);
  });

  it("desconectar la cuenta olvida la terminal", async () => {
    await linkFake();
    const response = await disconnect(
      authedRequest("http://localhost/api/payments/fake/disconnect", {
        uid: "tiaadmin",
        body: { workspaceId: WID, locationId: "tia" },
      }),
      params({ provider: "fake" }),
    );
    expect(response.status).toBe(200);
    expect(firestore.raw(`${W}/paymentTerminals/tia`)).toBeUndefined();
  });

  it("con la bandera apagada, 404", async () => {
    firestore.seed("appConfig/featureFlags", {});
    expect((await terminalAction("tiaadmin", { locationId: "tia", action: "list" })).status).toBe(
      404,
    );
  });
});

describe("cobrar con terminal (D-21.4 a D-21.6)", () => {
  it("sin terminal ligada no cobra", async () => {
    const response = await chargeAs("tiaventas", SALE);
    expect(response.status).toBe(409);
    expect(sale().pointCharge).toBeUndefined();
  });

  it("ventas manda el saldo; queda esperando y el intento es de terminal", async () => {
    await linkFake();
    const response = await chargeAs("tiaventas", SALE);
    expect(response.status).toBe(200);
    const body = (await response.json()) as { intentId: string; orderId: string };
    expect(pointCharge()).toMatchObject({
      intentId: body.intentId,
      orderId: body.orderId,
      amountCents: 40_000,
      status: "waiting",
      terminalId: FAKE_TERMINAL_ID,
    });
    expect(firestore.raw(`paymentIntents/${WID}__${body.intentId}`)).toMatchObject({
      channel: "point",
      checkoutId: body.orderId,
      terminalId: FAKE_TERMINAL_ID,
      status: "open",
    });
    // Un cobro a la vez por documento.
    expect((await chargeAs("tiaventas", SALE)).status).toBe(409);
  });

  it("no cobra más que el saldo ni gente de otra ubicación", async () => {
    await linkFake();
    expect((await chargeAs("tiaventas", { ...SALE, amountCents: 50_000 })).status).toBe(400);
    expect((await chargeAs("primo", SALE)).status).toBe(403);
  });

  it("Revisar asienta el pago como tarjeta, una sola vez", async () => {
    await linkFake();
    await chargeAs("tiaventas", { ...SALE, amountCents: 15_000 });
    const first = await refreshAs("tiaventas", SALE);
    expect(first.status).toBe(200);
    expect(sale()).toMatchObject({ paidCents: 25_000 });
    expect(sale().payments).toEqual([
      expect.objectContaining({
        amountCents: 15_000,
        method: "card",
        byName: "Mercado Pago Point",
      }),
    ]);
    expect(pointCharge().status).toBe("approved");
    await refreshAs("tiaventas", SALE);
    expect(sale()).toMatchObject({ paidCents: 25_000 });
    expect(sale().payments).toHaveLength(1);
  });

  it("el webhook encuentra el cobro por la orden y lo asienta", async () => {
    await linkFake();
    const { orderId } = (await (await chargeAs("tiaventas", SALE)).json()) as { orderId: string };
    const response = await webhook(
      new Request("http://localhost/api/payments/fake/webhook", {
        method: "POST",
        body: JSON.stringify({ type: "order", data: { id: orderId } }),
      }),
      params({ provider: "fake" }),
    );
    expect(response.status).toBe(200);
    expect(sale()).toMatchObject({ paidCents: 50_000 });
    expect(pointCharge().status).toBe("approved");
  });

  it("una tarjeta rechazada lo deja dicho y deja volver a cobrar", async () => {
    await linkFake();
    const { intentId } = (await (await chargeAs("tiaventas", SALE)).json()) as {
      intentId: string;
    };
    const rejected = encodeFakePayment({
      ref: `${WID}_${intentId}`,
      amountCents: 40_000,
      status: "rejected",
      refundedCents: 0,
      n: 1,
    });
    firestore.seed(`${W}/sales/v1`, {
      ...sale(),
      pointCharge: { ...pointCharge(), orderId: rejected },
    });
    await refreshAs("tiaventas", SALE);
    expect(pointCharge().status).toBe("rejected");
    expect(sale()).toMatchObject({ paidCents: 10_000 });
    expect((await chargeAs("tiaventas", SALE)).status).toBe(200);
  });

  it("cancelar respeta lo que diga la orden", async () => {
    await linkFake();
    const { intentId } = (await (await chargeAs("tiaventas", SALE)).json()) as {
      intentId: string;
    };
    const cancelled = encodeFakePayment({
      ref: `${WID}_${intentId}`,
      amountCents: 40_000,
      status: "cancelled",
      refundedCents: 0,
      n: 1,
    });
    firestore.seed(`${W}/sales/v1`, {
      ...sale(),
      pointCharge: { ...pointCharge(), orderId: cancelled },
    });
    expect((await cancelAs("tiaventas", SALE)).status).toBe(200);
    expect(pointCharge().status).toBe("cancelled");
    expect(firestore.raw(`paymentIntents/${WID}__${intentId}`)).toMatchObject({
      status: "expired",
    });
    expect(sale()).toMatchObject({ paidCents: 10_000 });
    // Ya terminó: no se cancela dos veces.
    expect((await cancelAs("tiaventas", SALE)).status).toBe(409);
  });
});
