// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authedRequest, createFakeAdminAuth, FakeAdminFirestore } from "./fake-admin";

/**
 * Fase 22 · depósitos y comisiones (D-22.4 a D-22.6). Sólo el admin de la ubicación pide y revisa
 * el reporte; cada renglón liberado se casa con su venta por la referencia o por la orden, lo demás
 * queda como "otros movimientos", y correrlo dos veces no duplica.
 */
const WID = "charly";
const W = `workspaces/${WID}`;
const INTENT = "0123456789abcdef01234567";

const state = vi.hoisted(() => ({ firestore: null as unknown }));

vi.mock("@/shared/api/firebase-admin", () => ({
  getAdminFirestore: () => state.firestore,
  getAdminAuth: () => createFakeAdminAuth({}),
  getAdminStorageBucket: () => null,
  getStorageBucketName: () => "test-bucket",
  getAdminMessaging: () => null,
}));

const { POST: settlements } = await import("@/app/api/payments/settlements/route");
const { encryptToken, currentTokenKey, getPaymentProvider, processSettlementReport } =
  await import("@/entities/payment/server");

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

const post = (uid: string, body: Record<string, unknown>) =>
  settlements(
    authedRequest("http://localhost/api/payments/settlements", {
      uid,
      body: { workspaceId: WID, locationId: "tia", ...body },
    }),
  );

beforeEach(() => {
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
  firestore.seed(`${W}/sales/v1`, { folio: "V-0001", locationId: "tia" });
  firestore.seed(`${W}/sales/v2`, { folio: "V-0002", locationId: "tia" });
  firestore.seed(`paymentIntents/${WID}__${INTENT}`, {
    workspaceId: WID,
    locationId: "tia",
    provider: "fake",
    target: { kind: "sale", id: "v1" },
    checkoutId: "ORD-A",
  });
  firestore.seed(`paymentIntents/${WID}__fedcba9876543210fedcba98`, {
    workspaceId: WID,
    locationId: "tia",
    provider: "fake",
    channel: "point",
    target: { kind: "sale", id: "v2" },
    checkoutId: "ORD-B",
  });
});

describe("POST /api/payments/settlements", () => {
  it("sólo el admin del punto pide y revisa", async () => {
    for (const uid of [WID, "tiaventas"]) {
      expect((await post(uid, { action: "request", days: 30 })).status).toBe(403);
    }
    expect((await post("tiaadmin", { action: "request", days: 12 })).status).toBe(400);
    expect((await post("tiaadmin", { action: "check" })).status).toBe(409);
    expect((await post("tiaadmin", { action: "request", days: 30 })).status).toBe(200);
    expect(firestore.raw(`${W}/paymentSettlementRuns/tia`)).toMatchObject({
      status: "requested",
      requestedByName: "tiaadmin",
    });
    const checked = await post("tiaadmin", { action: "check" });
    expect(await checked.json()).toEqual({ status: "ready", rows: 0, matchedRows: 0 });
    expect(firestore.raw(`${W}/paymentSettlementRuns/tia`)).toMatchObject({ status: "ready" });
  });
});

describe("casar el reporte con las ventas", () => {
  const csv = [
    "DATE;SOURCE_ID;EXTERNAL_REFERENCE;ORDER_MP;RECORD_TYPE;DESCRIPTION;GROSS_AMOUNT;MP_FEE_AMOUNT;TAXES_AMOUNT;NET_CREDIT_AMOUNT;NET_DEBIT_AMOUNT",
    `2026-12-02T10:00:00Z;111;${WID}_${INTENT};ORD-A;release;payment;500.00;-19.95;-2.50;477.55;0`,
    "2026-12-02T11:00:00Z;222;;ORD-B;release;payment;300.00;-10.00;0;290.00;0",
    "2026-12-02T12:00:00Z;333;venta-fuera;;release;payment;100.00;-4.00;0;96.00;0",
  ].join("\n");
  const fake = getPaymentProvider("fake")!;
  const stub = { ...fake, downloadReleaseReport: async () => csv };

  it("por referencia, por orden y otros movimientos; sin duplicar", async () => {
    await post("tiaadmin", { action: "request", days: 7 });
    const run = () =>
      processSettlementReport(firestore as never, {
        workspaceId: WID,
        locationId: "tia",
        resolveProvider: () => stub,
      });
    expect(await run()).toEqual({ status: "ready", rows: 3, matchedRows: 2 });
    await run();
    const rows = firestore.list(`${W}/paymentSettlements`);
    expect(rows).toHaveLength(3);
    const byId = Object.fromEntries(rows.map((row) => [String(row.data.sourceId), row.data]));
    expect(byId["111"]).toMatchObject({
      matched: true,
      folio: "V-0001",
      intentId: INTENT,
      grossCents: 50_000,
      feeCents: 1_995,
      taxesCents: 250,
      netCents: 47_755,
      locationId: "tia",
    });
    expect(byId["222"]).toMatchObject({ matched: true, folio: "V-0002" });
    expect(byId["333"]).toMatchObject({ matched: false, folio: null });
  });
});
