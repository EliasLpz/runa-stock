// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authedRequest, createFakeAdminAuth, FakeAdminFirestore } from "./fake-admin";

/**
 * Fase 22 · reembolsar desde Runa (D-22.1 a D-22.3). Sólo el admin de la ubicación; nunca más de
 * lo que queda del pago; el abono negativo lo asienta `applyPayment` y el motivo queda en el
 * documento. Con el proveedor simulado y un cobro con terminal ya asentado.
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
const { POST: refund } = await import("@/app/api/payments/refund/route");
const { encryptToken, currentTokenKey, FAKE_TERMINAL_ID } =
  await import("@/entities/payment/server");

let firestore: FakeAdminFirestore;
const SALE = { kind: "sale", id: "v1" };

function member(access: Record<string, string>) {
  return {
    status: "active",
    access,
    locationIds: Object.keys(access),
    workspaceStatus: "active",
    suspendedLocations: [],
  };
}

const call =
  (handler: (request: Request) => Promise<Response>, url: string) =>
  (uid: string, body: Record<string, unknown>) =>
    handler(authedRequest(`http://localhost${url}`, { uid, body: { workspaceId: WID, ...body } }));

const refundAs = call(refund, "/api/payments/refund");
const sale = () => firestore.raw(`${W}/sales/v1`)!;
let reference = "";

beforeEach(async () => {
  firestore = new FakeAdminFirestore();
  state.firestore = firestore;
  for (const uid of [WID, "tiaadmin", "tiaventas"]) {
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
  const key = currentTokenKey()!;
  firestore.seed(`${W}/paymentAccounts/tia`, {
    provider: "fake",
    externalUserId: "fake-collector",
    status: "active",
    liveMode: false,
    tokenExpiresAt: Date.now() + 100 * 24 * 60 * 60 * 1000,
    connectedBy: "tiaadmin",
    connectedAt: 1,
  });
  firestore.seed(`paymentSecrets/${WID}__tia`, {
    provider: "fake",
    accessTokenEnc: encryptToken("fake-access-x", key),
    refreshTokenEnc: null,
    keyVersion: key.version,
  });
  await call(terminals, "/api/payments/terminals")("tiaadmin", {
    locationId: "tia",
    action: "link",
    terminalId: FAKE_TERMINAL_ID,
  });
  await call(charge, "/api/payments/terminal")("tiaventas", { target: SALE });
  await call(refresh, "/api/payments/terminal/refresh")("tiaventas", { target: SALE });
  expect(sale().paidCents).toBe(50_000);
  reference = String((sale().payments as Array<{ reference: string }>)[0]!.reference);
});

describe("POST /api/payments/refund", () => {
  it("sólo el admin del punto: ni ventas ni el dueño", async () => {
    for (const uid of ["tiaventas", WID]) {
      const response = await refundAs(uid, {
        target: SALE,
        reference,
        amountCents: 1_000,
        reason: "No le quedó",
      });
      expect(response.status).toBe(403);
    }
    expect(sale().paidCents).toBe(50_000);
  });

  it("parcial, otro parcial y el resto: abonos negativos y su motivo", async () => {
    const first = await refundAs("tiaadmin", {
      target: SALE,
      reference,
      amountCents: 10_000,
      reason: "Devolvió un cable",
    });
    expect(first.status).toBe(200);
    expect(sale().paidCents).toBe(40_000);
    expect(sale().payments).toContainEqual(
      expect.objectContaining({ amountCents: -10_000, method: "card", reference }),
    );
    expect(sale().refundLog).toEqual([
      expect.objectContaining({
        amountCents: 10_000,
        reason: "Devolvió un cable",
        byName: "tiaadmin",
        reference,
      }),
    ]);
    await refundAs("tiaadmin", { target: SALE, reference, amountCents: 10_000, reason: "Otro" });
    expect(sale().paidCents).toBe(30_000);
    const tooMuch = await refundAs("tiaadmin", {
      target: SALE,
      reference,
      amountCents: 30_000,
      reason: "Todo",
    });
    expect(tooMuch.status).toBe(400);
    await refundAs("tiaadmin", { target: SALE, reference, amountCents: null, reason: "El resto" });
    expect(sale().paidCents).toBe(10_000);
    expect(sale().refundLog).toHaveLength(3);
    const done = await refundAs("tiaadmin", {
      target: SALE,
      reference,
      amountCents: null,
      reason: "Otra vez",
    });
    expect(done.status).toBe(409);
  });

  it("pide motivo y un pago que sea de aquí", async () => {
    expect(
      (await refundAs("tiaadmin", { target: SALE, reference, amountCents: null, reason: "" }))
        .status,
    ).toBe(400);
    expect(
      (
        await refundAs("tiaadmin", {
          target: SALE,
          reference: "ORD-ajena",
          amountCents: null,
          reason: "Prueba",
        })
      ).status,
    ).toBe(404);
  });
});
