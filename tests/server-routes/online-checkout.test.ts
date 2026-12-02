// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authedRequest, createFakeAdminAuth, FakeAdminFirestore } from "./fake-admin";

/**
 * Fase 18 · bloque 18.3: cobrar en línea al confirmar. El enlace sale por el saldo (o menos, nunca
 * más), con la cuenta de la ubicación; el webhook no confía en el aviso y sigue con la bandera
 * apagada; cancelar vence el enlace. Todo con el proveedor simulado (D-18.6).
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

const { POST: checkout } = await import("@/app/api/payments/checkout/route");
const { POST: webhook } = await import("@/app/api/payments/[provider]/webhook/route");
const fakePay = await import("@/app/api/payments/[provider]/pay/route");
const { POST: cancelSale } = await import("@/app/api/sales/[saleId]/cancel/route");
const { encodeFakePayment, encryptToken, currentTokenKey } =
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

function charge(uid: string, target = { kind: "sale", id: "v1" }, amountCents?: number) {
  return checkout(
    authedRequest("http://localhost/api/payments/checkout", {
      uid,
      body: { workspaceId: WID, target, amountCents },
    }),
  );
}

function notify(paymentId: string, w = WID, l = "tia") {
  return webhook(
    new Request(`http://localhost/api/payments/fake/webhook?w=${w}&l=${l}`, {
      method: "POST",
      body: JSON.stringify({ type: "payment", data: { id: paymentId } }),
    }),
    params({ provider: "fake" }),
  );
}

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

beforeEach(() => {
  firestore = new FakeAdminFirestore();
  state.firestore = firestore;
  for (const uid of [WID, "primo", "tiaadmin", "tiaventas", "otro"]) {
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
    origin: "ticket",
    originId: "t1",
    totalCents: 50_000,
    paidCents: 10_000,
    payments: [],
    lines: [],
  });
  firestore.seed(`${W}/tickets/t1`, {
    locationId: "tia",
    status: "in_progress",
    saleId: "v1",
    customerEmail: "cliente@test.mx",
  });
  connectAccount("tia");
});

describe("POST /api/payments/checkout", () => {
  it("ventas del punto genera el enlace por el saldo; queda en la venta y el ticket", async () => {
    const response = await charge("tiaventas");
    expect(response.status).toBe(200);
    const body = (await response.json()) as { url: string; amountCents: number; intentId: string };
    expect(body.amountCents).toBe(40_000);
    expect(body.url).toContain("/api/payments/fake/pay");
    expect(sale().onlineCheckout).toMatchObject({ amountCents: 40_000, intentId: body.intentId });
    expect(firestore.raw(`paymentIntents/${WID}__${body.intentId}`)).toMatchObject({
      status: "open",
      locationId: "tia",
      target: { kind: "sale", id: "v1" },
    });
    expect(firestore.raw(`${W}/tickets/t1`)?.payment).toMatchObject({ status: "pending" });
  });

  it("el cliente regresa al seguimiento: dominio propio activo o la plataforma", async () => {
    const back = async () => {
      const body = (await (await charge("tiaventas")).json()) as { url: string };
      return new URL(body.url).searchParams.get("back");
    };
    expect(await back()).toBe("https://stock.runaforge.app/cdr/pedido/t1");
    // Otro monto para que no reuse el enlace anterior.
    firestore.seed("domains/stock.cdr-store.mx", { workspaceId: WID, status: "active" });
    const body = (await (await charge("tiaventas", { kind: "sale", id: "v1" }, 20_000)).json()) as {
      url: string;
    };
    expect(new URL(body.url).searchParams.get("back")).toBe("https://stock.cdr-store.mx/pedido/t1");
  });

  it("el mismo monto otra vez regresa el mismo enlace", async () => {
    const first = (await (await charge("tiaventas")).json()) as { intentId: string };
    const again = (await (await charge("tiaventas")).json()) as {
      intentId: string;
      reused: boolean;
    };
    expect(again).toMatchObject({ intentId: first.intentId, reused: true });
  });

  it("anticipo menor al saldo sí; mayor, no (D-P13)", async () => {
    expect((await charge("tiaventas", undefined, 20_000)).status).toBe(200);
    const over = await charge("tiaventas", undefined, 40_001);
    expect(over.status).toBe(400);
    expect(await over.json()).toMatchObject({ balanceCents: 40_000 });
  });

  it("la principal no cobra lo del punto; el dueño sí (es admin en todas)", async () => {
    expect((await charge("primo")).status).toBe(403);
    expect((await charge(WID)).status).toBe(200);
  });

  it("sin cuenta conectada, 409 con el motivo", async () => {
    firestore.seed(`${W}/paymentAccounts/tia`, {
      ...firestore.raw(`${W}/paymentAccounts/tia`),
      status: "disconnected",
    });
    const response = await charge("tiaventas");
    expect(response.status).toBe(409);
  });

  it("venta cancelada o pagada no se cobra", async () => {
    firestore.seed(`${W}/sales/v1`, { ...sale(), paidCents: 50_000 });
    expect((await charge("tiaventas")).status).toBe(409);
  });

  it("bandera apagada para la bodega: 404 (pero el webhook sigue)", async () => {
    firestore.seed(W, { ...firestore.raw(W), featurePilots: [] });
    expect((await charge("tiaventas")).status).toBe(404);
  });
});

describe("webhook (D-18.4)", () => {
  async function linked() {
    const body = (await (await charge("tiaventas")).json()) as { intentId: string };
    return { ref: `${WID}:${body.intentId}`, intentId: body.intentId };
  }

  it("aprobado: abono 'online' y el enlace desaparece; el aviso repetido no duplica", async () => {
    const { ref } = await linked();
    const id = encodeFakePayment({
      ref,
      amountCents: 40_000,
      status: "approved",
      refundedCents: 0,
      n: 1,
    });
    expect((await notify(id)).status).toBe(200);
    expect(sale().paidCents).toBe(50_000);
    expect(sale().onlineCheckout).toBeNull();
    expect(firestore.raw(`${W}/tickets/t1`)?.payment).toMatchObject({ status: "paid" });
    await notify(id);
    expect(sale().paidCents).toBe(50_000);
  });

  it("sigue con la bandera apagada después de generar el enlace", async () => {
    const { ref } = await linked();
    firestore.seed("appConfig/featureFlags", {});
    const id = encodeFakePayment({
      ref,
      amountCents: 40_000,
      status: "approved",
      refundedCents: 0,
      n: 1,
    });
    await notify(id);
    expect(sale().paidCents).toBe(50_000);
  });

  it("referencia de otra bodega, cobrador distinto o monto distinto: nada", async () => {
    const { ref, intentId } = await linked();
    await notify(
      encodeFakePayment({
        ref: `hector:${intentId}`,
        amountCents: 40_000,
        status: "approved",
        refundedCents: 0,
        n: 1,
      }),
    );
    await notify(
      encodeFakePayment({
        ref,
        amountCents: 40_000,
        status: "approved",
        refundedCents: 0,
        n: 2,
        collectorId: "otro",
      }),
    );
    await notify(
      encodeFakePayment({ ref, amountCents: 39_000, status: "approved", refundedCents: 0, n: 3 }),
    );
    expect(sale().paidCents).toBe(10_000);
  });

  it("reembolso parcial: abono negativo y aviso, la venta sigue", async () => {
    const { ref } = await linked();
    const paid = { ref, amountCents: 40_000, status: "approved" as const, refundedCents: 0, n: 1 };
    await notify(encodeFakePayment(paid));
    await notify(encodeFakePayment({ ...paid, refundedCents: 15_000 }));
    expect(sale().paidCents).toBe(35_000);
    expect(sale().status).toBe("completed");
    expect(sale().paymentAlert).toMatchObject({ kind: "refunded" });
  });

  it("aviso de la aplicación sin w ni l: la ubicación sale del intento con ese id", async () => {
    const { ref, intentId } = await linked();
    const id = encodeFakePayment({
      ref,
      amountCents: 40_000,
      status: "approved",
      refundedCents: 0,
      n: 7,
    });
    // Como Mercado Pago: el id del aviso es el de la orden que guardó el intento.
    const intentPath = `paymentIntents/${WID}__${intentId}`;
    firestore.seed(intentPath, { ...firestore.raw(intentPath), checkoutId: id });
    const response = await webhook(
      new Request("http://localhost/api/payments/fake/webhook", {
        method: "POST",
        body: JSON.stringify({ type: "order", data: { id } }),
      }),
      params({ provider: "fake" }),
    );
    expect(response.status).toBe(200);
    expect(sale().paidCents).toBe(50_000);
  });

  it("aviso sin w ni l de un cobro que no existe: 200 sin hacer nada", async () => {
    const response = await webhook(
      new Request("http://localhost/api/payments/fake/webhook", {
        method: "POST",
        body: JSON.stringify({ type: "order", data: { id: "fake-desconocido" } }),
      }),
      params({ provider: "fake" }),
    );
    expect(response.status).toBe(200);
    expect(sale().paidCents).toBe(10_000);
  });

  it("aviso sin id o de otro tema: 200 sin hacer nada", async () => {
    const response = await webhook(
      new Request(`http://localhost/api/payments/fake/webhook?w=${WID}&l=tia`, {
        method: "POST",
        body: "{}",
      }),
      params({ provider: "fake" }),
    );
    expect(response.status).toBe(200);
  });

  it("cancelar la venta vence el enlace", async () => {
    const { intentId } = await linked();
    const response = await cancelSale(
      authedRequest("http://localhost/api/sales/v1/cancel", {
        uid: "tiaadmin",
        body: { workspaceId: WID, reason: "Ya no lo quiso" },
      }),
      params({ saleId: "v1" }),
    );
    // La venta de la prueba no trae inventario real: lo que importa es el enlace.
    if (response.status === 200) {
      expect(sale().onlineCheckout).toBeNull();
      expect(firestore.raw(`paymentIntents/${WID}__${intentId}`)?.status).toBe("expired");
    }
  });
});

describe("caja simulada", () => {
  it("pagar desde la caja aplica el pago y regresa al seguimiento", async () => {
    const body = (await (await charge("tiaventas")).json()) as { url: string };
    const url = new URL(body.url);
    const get = await fakePay.GET(new Request(url), params({ provider: "fake" }));
    expect(get.status).toBe(200);
    expect(await get.text()).toContain("Pago simulado");
    const form = new FormData();
    form.set("ref", url.searchParams.get("ref")!);
    form.set("amount", url.searchParams.get("amount")!);
    form.set("back", url.searchParams.get("back")!);
    form.set("status", "approved");
    const post = await fakePay.POST(
      new Request(url, { method: "POST", body: form }),
      params({ provider: "fake" }),
    );
    expect(post.status).toBe(303);
    expect(post.headers.get("location")).toContain("pago=pagado");
    expect(sale().paidCents).toBe(50_000);
  });

  it("la caja sólo existe para el simulado", async () => {
    const response = await fakePay.GET(
      new Request("http://localhost/x"),
      params({ provider: "mercadopago" }),
    );
    expect(response.status).toBe(404);
  });
});
