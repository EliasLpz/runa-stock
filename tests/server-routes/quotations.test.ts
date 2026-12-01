// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authedRequest, createFakeAdminAuth, FakeAdminFirestore } from "./fake-admin";

/**
 * Fase 8 · cotizaciones: borrador → emitida (congelada) → aprobada (se vuelve venta) | rechazada.
 * Al aprobar avisa y no bloquea si no alcanza el stock. "vendedor" cotiza en la principal,
 * "tiaventas" en el punto "tia", "ops" opera la principal y "primo" es admin de la principal.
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

const { POST: createOrder } = await import("@/app/api/inventory/purchase-orders/route");
const { POST: receive } = await import("@/app/api/inventory/receive/route");
const { POST: cancelSale } = await import("@/app/api/sales/[saleId]/cancel/route");
const { POST: salePayment } = await import("@/app/api/sales/[saleId]/payments/route");
const { POST: createQuotation } = await import("@/app/api/quotations/route");
const { POST: saveQuotation } = await import("@/app/api/quotations/[quotationId]/route");
const { POST: issue } = await import("@/app/api/quotations/[quotationId]/issue/route");
const { POST: reject } = await import("@/app/api/quotations/[quotationId]/reject/route");
const { POST: reopen } = await import("@/app/api/quotations/[quotationId]/reopen/route");
const { POST: pay } = await import("@/app/api/quotations/[quotationId]/payments/route");
const { POST: approve } = await import("@/app/api/quotations/[quotationId]/approve/route");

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

function params<T>(value: T) {
  return { params: Promise.resolve(value) } as never;
}

function post(path: string, uid: string, body: Record<string, unknown>, workspaceId = WID) {
  return authedRequest(`http://localhost${path}`, { uid, body: { workspaceId, ...body } });
}

/** 5 cables a $100 y una laptop a $4,500 recibidos en la principal. */
async function seedStock() {
  const response = await createOrder(
    post("/api/inventory/purchase-orders", "primo", {
      order: {
        supplierId: null,
        purchasedAt: 1,
        totalPaidCents: 500000,
        lines: [
          { kind: "item", productId: "cable", qty: 5, unitCostCents: 10000 },
          { kind: "item", productId: "laptop", qty: 1, unitCostCents: 450000 },
        ],
      },
    }),
  );
  const { orderId } = await response.json();
  const lines = firestore.raw(`${W}/purchaseOrders/${orderId}`)?.lines as Array<{ lineId: string }>;
  await receive(
    post("/api/inventory/receive", "primo", {
      orderId,
      lineId: lines[0].lineId,
      condition: "good",
      qty: 5,
    }),
  );
  const unit = await receive(
    post("/api/inventory/receive", "primo", {
      orderId,
      lineId: lines[1].lineId,
      condition: "good",
      serial: "5CD1",
    }),
  );
  return { unitId: (await unit.json()).unitId as string };
}

const stockQty = (id: string) => Number(firestore.raw(`${W}/stock/${id}`)?.qty ?? 0);
const quotation = (id: string) => firestore.raw(`${W}/quotations/${id}`) ?? {};
const sale = (id: string) => firestore.raw(`${W}/sales/${id}`) ?? {};

/** 7 cables a $150 y una laptop a $9,000, con 5% de descuento y un concepto libre. */
function draft(extra: Record<string, unknown> = {}) {
  return {
    locationId: "main",
    customerId: "oficina",
    lines: [
      { kind: "product", productId: "cable", condition: "good", qty: 7, unitPriceCents: 15000 },
      { kind: "product", productId: "laptop", condition: "good", qty: 1, unitPriceCents: 900000 },
      { kind: "free", description: "Instalación", qty: 1, unitPriceCents: 20000 },
    ],
    discountPct: 5,
    discountReason: "Cliente frecuente",
    validDays: 15,
    terms: null,
    notes: null,
    ...extra,
  };
}

async function create(uid = "vendedor", body = draft()) {
  const response = await createQuotation(post("/api/quotations", uid, { quotation: body }));
  return { response, body: await response.json() };
}

function action(
  handler: (request: Request, context: never) => Promise<Response>,
  name: string,
  uid: string,
  quotationId: string,
  body: Record<string, unknown> = {},
) {
  return handler(
    post(`/api/quotations/${quotationId}/${name}`, uid, body),
    params({ quotationId }),
  );
}

beforeEach(() => {
  firestore = new FakeAdminFirestore();
  state.firestore = firestore;
  for (const uid of [WID, "primo", "ops", "vendedor", "tiaventas"]) {
    firestore.seed(`users/${uid}`, { roles: [], status: "active", displayName: uid });
  }
  firestore.seed(W, { status: "active", name: "Charly", ownerId: WID });
  firestore.seed(`${W}/members/primo`, member({ main: "admin" }));
  firestore.seed(`${W}/members/ops`, member({ main: "operaciones" }));
  firestore.seed(`${W}/members/vendedor`, member({ main: "ventas" }));
  firestore.seed(`${W}/members/tiaventas`, member({ tia: "ventas" }));
  firestore.seed(`${W}/branches/tia`, {
    name: "Tía",
    status: "active",
    defaultPaymentMode: "consignment",
    archivedAt: null,
  });
  firestore.seed(`${W}/products/laptop`, product("Laptop HP", { serialized: true }));
  firestore.seed(`${W}/products/cable`, product("Cable"));
  firestore.seed(`${W}/people/oficina`, {
    name: "Oficina Norte",
    phone: "5512345678",
    customer: true,
    customerLocationIds: ["main"],
    archivedAt: null,
  });
  firestore.seed(`${W}/customerLinks/main__oficina`, {
    personId: "oficina",
    locationId: "main",
    name: "Oficina Norte",
    phone: "5512345678",
    createdAt: 1,
    archivedAt: null,
  });
});

describe("borrador y emisión", () => {
  it("guarda con totales y descuento; emitida ya no se edita", async () => {
    const { response, body } = await create();
    expect(response.status).toBe(201);
    expect(body.folio).toBe("C-0001");
    const saved = quotation(body.quotationId);
    expect(saved.status).toBe("draft");
    expect(saved.subtotalCents).toBe(7 * 15000 + 900000 + 20000);
    // 5% de $10,250 = $512.50 (Ajustes 8: el descuento se captura en porcentaje).
    expect(saved.discountCents).toBe(51250);
    expect(saved.discountPct).toBe(5);
    expect(saved.totalCents).toBe(7 * 15000 + 900000 + 20000 - 51250);
    // Sin tasa en Documentos PDF, se congela el 16% de inicio.
    expect(saved.taxPct).toBe(16);
    expect(saved.customerName).toBe("Oficina Norte");

    const edited = await action(saveQuotation, "", "vendedor", body.quotationId, {
      quotation: draft({ discountPct: 0, discountReason: null }),
    });
    expect(edited.status).toBe(200);
    expect(quotation(body.quotationId).discountCents).toBe(0);

    expect((await action(issue, "issue", "vendedor", body.quotationId)).status).toBe(200);
    const issued = quotation(body.quotationId);
    expect(issued.status).toBe("sent");
    expect(Number(issued.validUntil)).toBeGreaterThan(Number(issued.issuedAt));

    const late = await action(saveQuotation, "", "vendedor", body.quotationId, {
      quotation: draft(),
    });
    expect(late.status).toBe(409);
  });

  it("descuento sin motivo o líneas repetidas no pasan", async () => {
    expect((await create("vendedor", draft({ discountReason: null }))).response.status).toBe(400);
    const repeated = draft({
      lines: [
        { kind: "product", productId: "cable", condition: "good", qty: 1, unitPriceCents: 1 },
        { kind: "product", productId: "cable", condition: "good", qty: 2, unitPriceCents: 1 },
      ],
    });
    expect((await create("vendedor", repeated)).response.status).toBe(400);
  });

  it("operaciones no cotiza y un punto no toca las de la principal", async () => {
    expect((await create("ops")).response.status).toBe(403);
    const { body } = await create();
    expect((await action(issue, "issue", "tiaventas", body.quotationId)).status).toBe(403);
  });
});

describe("aprobar", () => {
  it("se vuelve venta con anticipo, descuento y concepto libre; sin stock avisa y sigue", async () => {
    const { unitId } = await seedStock();
    const { body } = await create();
    const id = body.quotationId as string;
    await action(issue, "issue", "vendedor", id);
    expect(
      (
        await action(pay, "payments", "vendedor", id, {
          amountCents: 100000,
          method: "transfer",
          reference: "  SPEI 123  ",
        })
      ).status,
    ).toBe(200);
    // Fase 17: la referencia se guarda recortada.
    expect((quotation(id).payments as Array<{ reference: string | null }>)[0].reference).toBe(
      "SPEI 123",
    );

    // Sin la serie de la laptop no se aprueba.
    expect((await action(approve, "approve", "vendedor", id)).status).toBe(400);

    const approved = await action(approve, "approve", "vendedor", id, {
      units: { [(quotation(id).lines as Array<{ lineId: string }>)[1].lineId]: [unitId] },
    });
    expect(approved.status).toBe(200);
    const result = await approved.json();
    expect(result.warnings.join(" ")).toContain("quedó en negativo");
    expect(stockQty("cable__good__main")).toBe(-2);
    expect(firestore.raw(`${W}/units/${unitId}`)?.status).toBe("sold");

    const created = sale(result.saleId);
    expect(created.origin).toBe("quotation");
    expect(created.originId).toBe(id);
    expect(created.totalCents).toBe(quotation(id).totalCents);
    expect(created.paidCents).toBe(100000);
    // Fase 17: al aprobar, la referencia pasa con el pago a la venta.
    expect((created.payments as Array<{ reference: string | null }>)[0].reference).toBe("SPEI 123");
    expect((created.extraLines as unknown[]).length).toBe(1);
    expect(created.discountCents).toBe(51250);
    expect(firestore.raw(`${W}/saleCosts/${result.saleId}`)?.pending).toBe(true);
    expect(quotation(id).status).toBe("approved");
    expect(quotation(id).saleId).toBe(result.saleId);

    // Abono desde la cotización: lo ven la venta y la cotización.
    await action(pay, "payments", "vendedor", id, { amountCents: 50000, method: "cash" });
    expect(sale(result.saleId).paidCents).toBe(150000);
    expect(quotation(id).paidCents).toBe(150000);
    // Abono desde la venta: también.
    await salePayment(
      post(`/api/sales/${result.saleId}/payments`, "vendedor", {
        amountCents: 1000,
        method: "cash",
      }),
      params({ saleId: result.saleId }),
    );
    expect(quotation(id).paidCents).toBe(151000);

    // Una aprobada no se descongela; cancelar la venta la regresa a emitida.
    expect((await action(reopen, "reopen", "primo", id)).status).toBe(409);
    await cancelSale(
      post(`/api/sales/${result.saleId}/cancel`, "primo", { reason: "Cambió de idea" }),
      params({ saleId: result.saleId }),
    );
    expect(quotation(id).status).toBe("sent");
    expect(quotation(id).saleId).toBeNull();
    expect(stockQty("cable__good__main")).toBe(5);
  });
});

describe("cada ubicación opera las suyas (1-dic-2026)", () => {
  it("el admin de la principal no cobra, aprueba ni rechaza una cotización de un punto", async () => {
    firestore.seed(`${W}/quotations/qtia`, {
      locationId: "tia",
      status: "sent",
      folio: "C-0099",
      totalCents: 10000,
      paidCents: 0,
      payments: [],
      saleId: null,
    });
    expect(
      (await action(pay, "payments", "primo", "qtia", { amountCents: 1000, method: "cash" }))
        .status,
    ).toBe(403);
    expect((await action(approve, "approve", "primo", "qtia")).status).toBe(403);
    expect((await action(reject, "reject", "primo", "qtia", { reason: "No" })).status).toBe(403);
    expect(quotation("qtia")).toMatchObject({ status: "sent", paidCents: 0 });
    // Su gente sí.
    expect(
      (await action(pay, "payments", "tiaventas", "qtia", { amountCents: 1000, method: "cash" }))
        .status,
    ).toBe(200);
  });
});

describe("rechazar y descongelar", () => {
  it("rechazada es terminal; sólo el admin la regresa a borrador", async () => {
    const { body } = await create();
    const id = body.quotationId as string;
    expect((await action(reject, "reject", "vendedor", id)).status).toBe(409);
    await action(issue, "issue", "vendedor", id);
    expect((await action(reject, "reject", "vendedor", id, { reason: "Muy caro" })).status).toBe(
      200,
    );
    expect(quotation(id).status).toBe("rejected");
    expect((await action(approve, "approve", "vendedor", id)).status).toBe(409);
    expect(
      (await action(pay, "payments", "vendedor", id, { amountCents: 1, method: "cash" })).status,
    ).toBe(409);
    expect((await action(reopen, "reopen", "vendedor", id)).status).toBe(403);
    expect((await action(reopen, "reopen", "primo", id)).status).toBe(200);
    expect(quotation(id).status).toBe("draft");
    expect(quotation(id).rejectReason).toBeNull();
  });
});
