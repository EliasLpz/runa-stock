// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authedRequest, createFakeAdminAuth, FakeAdminFirestore } from "./fake-admin";

/**
 * Fase 18 · bloques 18.4 y 18.5: el pedido de la tienda por el servidor. Precio de la vitrina y
 * envío de la entrega de la tienda (nunca los del cliente); con "cobro al pedir" el pago aprobado
 * crea venta, abono y ticket de una vez; OXXO deja el ticket esperando su pago y, si vence, se
 * cancela. Todo con el proveedor simulado (D-18.6).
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

const { POST: createPurchase } = await import("@/app/api/inventory/purchase-orders/route");
const { POST: receive } = await import("@/app/api/inventory/receive/route");
const { POST: saveStorefront } = await import("@/app/api/storefront/route");
const { POST: saveFulfillment } = await import("@/app/api/storefront/fulfillment/route");
const { POST: saveSettings } = await import("@/app/api/payments/settings/route");
const { POST: placeOrder } = await import("@/app/api/storefront/order/route");
const { POST: webhook } = await import("@/app/api/payments/[provider]/webhook/route");
const { encodeFakePayment, encryptToken, currentTokenKey, findPendingOrder } =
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

function product(name: string, extra: Record<string, unknown> = {}) {
  return {
    name,
    brand: null,
    model: null,
    category: null,
    barcodes: [],
    supplierId: null,
    images: [],
    publicPriceCents: null,
    serialized: false,
    notes: null,
    createdAt: 1,
    archivedAt: null,
    ...extra,
  };
}

function post(path: string, uid: string, body: Record<string, unknown>) {
  return authedRequest(`http://localhost${path}`, { uid, body: { workspaceId: WID, ...body } });
}

const ADDRESS = {
  recipient: "Lupita Pérez",
  phone: "5512345678",
  street: "Av. Juárez 10",
  neighborhood: "Centro",
  postalCode: "06000",
  city: "Cuauhtémoc",
  state: "CDMX",
  references: null,
};

const CUSTOMER = {
  customerName: "Lupita",
  customerPhone: "5512345678",
  customerEmail: "",
  note: "",
};

/** 5 cables recibidos en la principal, la tienda abierta y el cable a $120 en la vitrina. */
async function openStore() {
  const response = await createPurchase(
    post("/api/inventory/purchase-orders", "primo", {
      order: {
        supplierId: null,
        purchasedAt: 1,
        totalPaidCents: 50_000,
        lines: [{ kind: "item", productId: "cable", qty: 5, unitCostCents: 10_000 }],
      },
    }),
  );
  const { orderId } = (await response.json()) as { orderId: string };
  const lines = firestore.raw(`${W}/purchaseOrders/${orderId}`)?.lines as Array<{ lineId: string }>;
  await receive(
    post("/api/inventory/receive", "primo", {
      orderId,
      lineId: lines[0].lineId,
      condition: "good",
      qty: 5,
    }),
  );
  // Precio de la vitrina: el de Existencias de la principal (Fase 27: el preferente no sale aquí).
  firestore.seed(`${W}/locationPrices/main__cable`, {
    locationId: "main",
    productId: "cable",
    priceCents: 12_000,
    updatedAt: 1,
  });
  const store = await saveStorefront(
    post("/api/storefront", "primo", {
      storefront: {
        locationId: "main",
        title: "Charly Celulares",
        isOpen: true,
        whatsapp: "5512345678",
        message: null,
        publishMode: "all",
      },
    }),
  );
  expect(store.status).toBe(200);
}

function fulfillment(uid: string, delivery: Record<string, unknown> = {}) {
  return saveFulfillment(
    post("/api/storefront/fulfillment", uid, {
      fulfillment: {
        locationId: "main",
        pickup: { enabled: true, note: "Lunes a sábado" },
        delivery: {
          enabled: true,
          coverageNote: "CDMX",
          costMode: "fixed",
          feeCents: 9_900,
          freeOverCents: null,
          note: null,
          ...delivery,
        },
      },
    }),
  );
}

function settings(uid: string, collectAt: "on_confirm" | "on_order", acceptDelayed = false) {
  return saveSettings(
    post("/api/payments/settings", uid, { locationId: "main", collectAt, acceptDelayed }),
  );
}

function order(extra: Record<string, unknown> = {}) {
  return placeOrder(
    new Request("http://localhost/api/storefront/order", {
      method: "POST",
      body: JSON.stringify({
        workspaceId: WID,
        locationId: "main",
        customer: CUSTOMER,
        lines: [{ productId: "cable", condition: "good", qty: 2 }],
        ...extra,
      }),
    }),
  );
}

const delivery = { fulfillment: { method: "delivery", address: ADDRESS } };

function connectAccount(locationId: string) {
  const key = currentTokenKey()!;
  firestore.seed(`${W}/paymentAccounts/${locationId}`, {
    provider: "fake",
    externalUserId: "fake-collector",
    externalLabel: "vendedor.prueba@example.com",
    status: "active",
    liveMode: false,
    tokenExpiresAt: Date.now() + 100 * 24 * 60 * 60 * 1000,
    connectedBy: "primo",
    connectedAt: 1,
  });
  firestore.seed(`paymentSecrets/${WID}__${locationId}`, {
    provider: "fake",
    accessTokenEnc: encryptToken("fake-access-x", key),
    refreshTokenEnc: null,
    keyVersion: key.version,
  });
}

function notify(paymentId: string) {
  return webhook(
    new Request(`http://localhost/api/payments/fake/webhook?w=${WID}&l=main`, {
      method: "POST",
      body: JSON.stringify({ type: "payment", data: { id: paymentId } }),
    }),
    params({ provider: "fake" }),
  );
}

/** El pedido con cobro: su enlace, su intento y el ticket que tendrá. */
async function checkout(extra: Record<string, unknown> = delivery) {
  const response = await order(extra);
  expect(response.status).toBe(200);
  const body = (await response.json()) as {
    ticketId: string;
    checkoutUrl: string;
    amountCents: number;
  };
  const url = new URL(body.checkoutUrl);
  const ref = url.searchParams.get("ref")!;
  return { ...body, url, ref };
}

function paid(ref: string, amountCents: number, status = "approved", n = 1) {
  return encodeFakePayment({
    ref,
    amountCents,
    status: status as "approved",
    refundedCents: 0,
    n,
  });
}

const tickets = () => firestore.list(`${W}/tickets`);
const sales = () => firestore.list(`${W}/sales`);
const stockQty = () => Number(firestore.raw(`${W}/stock/cable__good__main`)?.qty ?? 0);

beforeEach(async () => {
  firestore = new FakeAdminFirestore();
  state.firestore = firestore;
  for (const uid of [WID, "primo", "vendedor", "ops", "tiaadmin"]) {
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
  firestore.seed("usernames/cdr", { ownerId: WID });
  firestore.seed(`${W}/members/primo`, member({ main: "admin" }));
  firestore.seed(`${W}/members/vendedor`, member({ main: "ventas" }));
  firestore.seed(`${W}/members/ops`, member({ main: "operaciones" }));
  firestore.seed(`${W}/members/tiaadmin`, member({ tia: "admin" }));
  firestore.seed(`${W}/branches/tia`, { name: "Tía", status: "active", archivedAt: null });
  firestore.seed(`${W}/products/cable`, product("Cable", { publicPriceCents: 20_000 }));
  await openStore();
});

describe("Ajustes → Entrega (18.4)", () => {
  it("admin o ventas de la ubicación; operaciones u otro punto, no", async () => {
    expect((await fulfillment("ops")).status).toBe(403);
    expect((await fulfillment("tiaadmin")).status).toBe(403);
    expect((await fulfillment("vendedor")).status).toBe(200);
    expect(firestore.raw(`storefronts/${WID}__main`)?.fulfillment).toMatchObject({
      pickup: { enabled: true },
      delivery: { enabled: true, costMode: "fixed", feeCents: 9_900, freeOverCents: null },
    });
  });

  it("sin forma de entrega o sin costo: 400", async () => {
    const none = await saveFulfillment(
      post("/api/storefront/fulfillment", "primo", {
        fulfillment: {
          locationId: "main",
          pickup: { enabled: false, note: null },
          delivery: {
            enabled: false,
            coverageNote: null,
            costMode: "fixed",
            feeCents: null,
            freeOverCents: null,
            note: null,
          },
        },
      }),
    );
    expect(none.status).toBe(400);
    expect((await fulfillment("primo", { feeCents: null })).status).toBe(400);
  });

  it("guardar la tienda después no borra la entrega", async () => {
    await fulfillment("primo");
    await saveStorefront(
      post("/api/storefront", "primo", {
        storefront: {
          locationId: "main",
          title: "Otra",
          isOpen: true,
          whatsapp: null,
          message: null,
          publishMode: "all",
        },
      }),
    );
    expect(firestore.raw(`storefronts/${WID}__main`)?.fulfillment).toMatchObject({
      delivery: { enabled: true },
    });
  });

  it("bandera apagada para la bodega: 404", async () => {
    firestore.seed(W, { ...firestore.raw(W), featurePilots: [] });
    expect((await fulfillment("primo")).status).toBe(404);
  });
});

describe("pedido sin cobro al pedir", () => {
  it("recoger: ticket con el precio de la vitrina", async () => {
    const response = await order();
    expect(response.status).toBe(200);
    const body = (await response.json()) as { ticketId: string; checkoutUrl: null };
    expect(body.checkoutUrl).toBeNull();
    expect(firestore.raw(`${W}/tickets/${body.ticketId}`)).toMatchObject({
      status: "new",
      locationId: "main",
      totalCents: 24_000,
      lines: [{ productId: "cable", qty: 2, priceCents: 12_000 }],
      fulfillment: null,
    });
  });

  it("envío: el costo lo pone el servidor y la dirección queda en el ticket", async () => {
    await fulfillment("primo");
    const body = (await (await order(delivery)).json()) as { ticketId: string };
    expect(firestore.raw(`${W}/tickets/${body.ticketId}`)?.fulfillment).toMatchObject({
      method: "delivery",
      feeCents: 9_900,
      costMode: "fixed",
      address: { postalCode: "06000" },
    });
  });

  it("envío gratis desde cierto monto", async () => {
    await fulfillment("primo", { costMode: "free_over", freeOverCents: 20_000 });
    const body = (await (await order(delivery)).json()) as { ticketId: string };
    expect(firestore.raw(`${W}/tickets/${body.ticketId}`)?.fulfillment).toMatchObject({
      feeCents: 0,
    });
  });

  it("envío con la tienda sin envíos, o con la bandera apagada: 400", async () => {
    expect((await order(delivery)).status).toBe(400);
    await fulfillment("primo");
    firestore.seed(W, { ...firestore.raw(W), featurePilots: [] });
    expect((await order(delivery)).status).toBe(400);
    expect((await order()).status).toBe(200);
  });

  it("más de lo que hay o tienda cerrada: 409", async () => {
    const many = await order({ lines: [{ productId: "cable", condition: "good", qty: 9 }] });
    expect(many.status).toBe(409);
    firestore.seed(`storefronts/${WID}__main`, {
      ...firestore.raw(`storefronts/${WID}__main`),
      isOpen: false,
    });
    expect((await order()).status).toBe(409);
  });

  it("guarda el permiso de avisos por WhatsApp sólo si lo marcó (Fase 20, D-20.9)", async () => {
    const yes = (await (
      await order({ customer: { ...CUSTOMER, whatsappOptIn: true } })
    ).json()) as { ticketId: string };
    expect(firestore.raw(`${W}/tickets/${yes.ticketId}`)?.whatsappOptIn).toBe(true);
    const no = (await (await order()).json()) as { ticketId: string };
    expect(firestore.raw(`${W}/tickets/${no.ticketId}`)?.whatsappOptIn).toBeUndefined();
    // Un valor raro no tumba el pedido: cuenta como no.
    expect((await order({ customer: { ...CUSTOMER, whatsappOptIn: null } })).status).toBe(200);
  });

  it("acepta el cliente ya validado (vacíos como null)", async () => {
    const response = await order({
      customer: { ...CUSTOMER, customerEmail: null, note: null },
    });
    expect(response.status).toBe(200);
  });

  it("el precio que manda el cliente se ignora", async () => {
    const body = (await (
      await order({
        lines: [{ productId: "cable", condition: "good", qty: 1, priceCents: 1 }],
      })
    ).json()) as { ticketId: string };
    expect(firestore.raw(`${W}/tickets/${body.ticketId}`)?.totalCents).toBe(12_000);
  });
});

describe("Cobro → ¿cuándo se cobra? (18.5)", () => {
  it("sólo el admin de la ubicación, con la cuenta conectada", async () => {
    expect((await settings("primo", "on_order")).status).toBe(409);
    connectAccount("main");
    expect((await settings("vendedor", "on_order")).status).toBe(403);
    expect((await settings("tiaadmin", "on_order")).status).toBe(403);
    expect((await settings("primo", "on_order", true)).status).toBe(200);
    expect(firestore.raw(`${W}/paymentAccounts/main`)).toMatchObject({
      collectAt: "on_order",
      acceptDelayed: true,
      status: "active",
    });
  });
});

describe("pedido con cobro al pedir", () => {
  beforeEach(async () => {
    connectAccount("main");
    await fulfillment("primo");
    await settings("primo", "on_order");
  });

  it("regresa el enlace por productos + envío; el ticket aún no existe", async () => {
    const result = await checkout();
    expect(result.amountCents).toBe(33_900);
    expect(result.url.pathname).toBe("/api/payments/fake/pay");
    expect(result.url.searchParams.get("delayed")).toBeNull();
    expect(result.url.searchParams.get("back")).toContain(`/cdr/pedido/${result.ticketId}`);
    expect(tickets()).toHaveLength(0);
    const pending = await findPendingOrder(firestore as never, WID, result.ticketId);
    expect(pending).toMatchObject({ status: "open", amountCents: 33_900, locationId: "main" });
    expect(pending?.retryUrl).toBe(result.checkoutUrl);
  });

  it("pedido mínimo de la ubicación: nunca menos de $10, sin contar el envío", async () => {
    const save = (minOrderCents: number | null) =>
      saveSettings(
        post("/api/payments/settings", "primo", {
          locationId: "main",
          collectAt: "on_order",
          acceptDelayed: false,
          minOrderCents,
        }),
      );
    const low = await save(500);
    expect(low.status).toBe(400);
    expect(((await low.json()) as { error: string }).error).toMatch(/menor a \$10/);
    expect((await save(1_000_000)).status).toBe(200);
    expect(firestore.raw(`${W}/paymentAccounts/main`)).toMatchObject({ minOrderCents: 1_000_000 });
    const response = await order(delivery);
    expect(response.status).toBe(400);
    expect(((await response.json()) as { error: string }).error).toMatch(/pedido mínimo/);
    expect(tickets()).toHaveLength(0);
    // Vacío vuelve al piso y el pedido pasa.
    expect((await save(null)).status).toBe(200);
    expect(firestore.raw(`${W}/paymentAccounts/main`)).toMatchObject({ minOrderCents: null });
    expect((await checkout()).amountCents).toBe(33_900);
  });

  it("pago aprobado: venta con línea de envío, abono en línea y ticket ligado; no duplica", async () => {
    const { ticketId, ref } = await checkout();
    const id = paid(ref, 33_900);
    expect((await notify(id)).status).toBe(200);
    await notify(id);
    expect(sales()).toHaveLength(1);
    const sale = sales()[0].data;
    expect(sale).toMatchObject({
      locationId: "main",
      origin: "ticket",
      originId: ticketId,
      totalCents: 33_900,
      paidCents: 33_900,
      soldByName: "Tienda en línea",
    });
    expect(sale.extraLines).toEqual([
      expect.objectContaining({ description: "Envío", unitPriceCents: 9_900, kind: "shipping" }),
    ]);
    expect(sale.payments).toEqual([expect.objectContaining({ method: "online" })]);
    expect(firestore.raw(`${W}/tickets/${ticketId}`)).toMatchObject({
      saleId: sales()[0].id,
      payment: { status: "paid" },
      fulfillment: { method: "delivery", feeCents: 9_900 },
    });
    expect(stockQty()).toBe(3);
  });

  it("monto distinto o cobrador ajeno: nada", async () => {
    const { ref } = await checkout();
    await notify(paid(ref, 30_000));
    await notify(
      encodeFakePayment({
        ref,
        amountCents: 33_900,
        status: "approved",
        refundedCents: 0,
        n: 2,
        collectorId: "otro",
      }),
    );
    expect(sales()).toHaveLength(0);
    expect(tickets()).toHaveLength(0);
  });

  it("si se acabó entre el pago y el aviso: avisa y vende igual", async () => {
    const { ticketId, ref } = await checkout();
    firestore.seed(`${W}/stock/cable__good__main`, {
      ...firestore.raw(`${W}/stock/cable__good__main`),
      qty: 1,
    });
    await notify(paid(ref, 33_900));
    expect(sales()).toHaveLength(1);
    expect(firestore.raw(`${W}/tickets/${ticketId}`)?.saleId).toBe(sales()[0].id);
  });

  it("OXXO: el ticket espera su pago y, al pagarse, se vende con el mismo ticket", async () => {
    await settings("primo", "on_order", true);
    const { ticketId, ref, url } = await checkout({});
    expect(url.searchParams.get("delayed")).toBe("1");
    await notify(paid(ref, 24_000, "pending"));
    expect(firestore.raw(`${W}/tickets/${ticketId}`)).toMatchObject({
      status: "new",
      payment: { status: "pending", method: "online" },
    });
    expect(firestore.raw(`${W}/tickets/${ticketId}`)?.orderIntentId).toBeTruthy();
    expect(firestore.raw(`${W}/tickets/${ticketId}`)?.saleId ?? null).toBeNull();
    await notify(paid(ref, 24_000, "approved"));
    expect(sales()).toHaveLength(1);
    expect(tickets()).toHaveLength(1);
    expect(firestore.raw(`${W}/tickets/${ticketId}`)).toMatchObject({
      saleId: sales()[0].id,
      payment: { status: "paid" },
    });
  });

  it("OXXO vencido: el ticket se cancela y no hay venta", async () => {
    await settings("primo", "on_order", true);
    const { ticketId, ref } = await checkout({});
    await notify(paid(ref, 24_000, "pending"));
    await notify(paid(ref, 24_000, "cancelled"));
    expect(sales()).toHaveLength(0);
    expect(firestore.raw(`${W}/tickets/${ticketId}`)?.status).toBe("cancelled");
  });

  it("al confirmar (lo de siempre): el pedido nace sin enlace", async () => {
    await settings("primo", "on_confirm");
    const body = (await (await order()).json()) as { checkoutUrl: string | null };
    expect(body.checkoutUrl).toBeNull();
    expect(tickets()).toHaveLength(1);
  });
});
