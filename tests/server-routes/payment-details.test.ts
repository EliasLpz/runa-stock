// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authedRequest, createFakeAdminAuth, FakeAdminFirestore } from "./fake-admin";

/**
 * Fase 17 · datos de pago: sólo el admin de esa ubicación los guarda (en un punto, por acceso
 * propio: ni el dueño ni el admin de la principal), la CLABE se revisa con su verificador, el
 * "sí/no" queda aparte y el seguimiento sólo los muestra con saldo (D-17.4).
 */
const WID = "charly";
const W = `workspaces/${WID}`;
const CLABE = "002010077777777771";

const state = vi.hoisted(() => ({ firestore: null as unknown }));

vi.mock("@/shared/api/firebase-admin", () => ({
  getAdminFirestore: () => state.firestore,
  getAdminAuth: () => createFakeAdminAuth({}),
  getAdminStorageBucket: () => null,
  getStorageBucketName: () => "test-bucket",
}));

const { POST: save } = await import("@/app/api/payment-details/route");
const { loadLinkedCharge, loadPaymentDetails } = await import("@/entities/payment-details/server");
const { paymentVisibility } = await import("@/entities/payment-details/model/schema");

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

function details(extra: Record<string, unknown> = {}) {
  return {
    enabled: true,
    holder: "Charly Celulares",
    bank: "BBVA",
    clabe: "002 010 07777777777 1",
    cardNumber: "",
    payLinkUrl: "",
    instructions: "",
    ...extra,
  };
}

function post(uid: string, locationId: string, body = details()) {
  return save(
    authedRequest("http://localhost/api/payment-details", {
      uid,
      body: { workspaceId: WID, locationId, details: body },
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

describe("guardar datos de pago", () => {
  it("en un punto sólo su admin; ni el dueño, ni la principal, ni ventas", async () => {
    expect((await post(WID, "tia")).status).toBe(403);
    expect((await post("primo", "tia")).status).toBe(403);
    expect((await post("tiaventas", "tia")).status).toBe(403);
    expect((await post("tiaadmin", "tia")).status).toBe(200);
    expect(firestore.raw(`${W}/paymentDetails/tia`)).toMatchObject({
      enabled: true,
      holder: "Charly Celulares",
      clabe: CLABE,
      cardNumber: null,
      payLinkUrl: null,
      updatedByName: "tiaadmin",
    });
    expect(firestore.raw(`${W}/paymentStatus/tia`)).toMatchObject({ enabled: true });
    // El "sí/no" no lleva la CLABE.
    expect(firestore.raw(`${W}/paymentStatus/tia`)?.clabe).toBeUndefined();
  });

  it("en la principal, el dueño o su admin; ventas no, ni un punto inexistente", async () => {
    expect((await post("vendedor", "main")).status).toBe(403);
    expect((await post("tiaadmin", "main")).status).toBe(403);
    expect((await post("primo", "main")).status).toBe(200);
    expect((await post(WID, "main")).status).toBe(200);
    expect((await post(WID, "fantasma")).status).toBe(403);
  });

  it("rechaza CLABE con verificador malo, de 17 dígitos y links sin https", async () => {
    expect((await post("primo", "main", details({ clabe: "002010077777777772" }))).status).toBe(
      400,
    );
    expect((await post("primo", "main", details({ clabe: "00201007777777777" }))).status).toBe(400);
    expect(
      (await post("primo", "main", details({ clabe: "", payLinkUrl: "http://pago.mx/x" }))).status,
    ).toBe(400);
    // Encendido sin ningún medio de pago no pasa; apagado sí se guarda.
    expect((await post("primo", "main", details({ clabe: "" }))).status).toBe(400);
    expect((await post("primo", "main", details({ clabe: "", enabled: false }))).status).toBe(200);
    expect(firestore.raw(`${W}/paymentStatus/main`)).toMatchObject({ enabled: false });
  });

  it("con la bandera apagada la ruta no existe", async () => {
    firestore.seed("appConfig/featureFlags", { enablePaymentDetails: false });
    expect((await post("primo", "main")).status).toBe(404);
  });
});

describe("seguimiento (D-17.4)", () => {
  async function visibility(ticket: { saleId?: string; quotationId?: string }, flag = true) {
    const db = state.firestore as never;
    const [loaded, charge] = await Promise.all([
      loadPaymentDetails(db, WID, "main"),
      loadLinkedCharge(db, WID, ticket),
    ]);
    return paymentVisibility({
      flagEnabled: flag,
      workspaceActive: true,
      ticketCancelled: false,
      details: loaded,
      charge,
    });
  }

  beforeEach(async () => {
    await post("primo", "main");
    firestore.seed(`${W}/sales/conSaldo`, {
      status: "completed",
      totalCents: 30000,
      paidCents: 10000,
    });
    firestore.seed(`${W}/sales/pagada`, {
      status: "completed",
      totalCents: 30000,
      paidCents: 30000,
    });
    firestore.seed(`${W}/quotations/borrador`, {
      status: "draft",
      totalCents: 50000,
      paidCents: 0,
      saleId: null,
    });
    firestore.seed(`${W}/quotations/enviada`, {
      status: "sent",
      totalCents: 50000,
      paidCents: 20000,
      saleId: null,
    });
    firestore.seed(`${W}/quotations/aprobada`, {
      status: "approved",
      totalCents: 30000,
      paidCents: 30000,
      saleId: "pagada",
    });
  });

  it("con saldo muestra los datos y el saldo, no el total", async () => {
    const shown = await visibility({ saleId: "conSaldo" });
    expect(shown).toMatchObject({ show: "details", balanceCents: 20000 });
    expect(await visibility({ quotationId: "enviada" })).toMatchObject({
      show: "details",
      balanceCents: 30000,
    });
  });

  it("sin venta, en borrador, pagado o con la bandera apagada no muestra datos", async () => {
    expect(await visibility({})).toEqual({ show: "none" });
    expect(await visibility({ quotationId: "borrador" })).toEqual({ show: "none" });
    expect(await visibility({ saleId: "pagada" })).toMatchObject({ show: "paid" });
    // La cotización aprobada manda a su venta.
    expect(await visibility({ quotationId: "aprobada" })).toMatchObject({ show: "paid" });
    expect(await visibility({ saleId: "conSaldo" }, false)).toEqual({ show: "none" });
  });
});
