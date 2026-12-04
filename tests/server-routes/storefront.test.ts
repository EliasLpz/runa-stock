// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authedRequest, createFakeAdminAuth, FakeAdminFirestore } from "./fake-admin";

/**
 * Fase 12 · tiendas: el admin de la ubicación configura su tienda, la vitrina se arma y se pone al
 * día sola tras mover stock, y un ticket se liga a su venta o a su cotización una sola vez.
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
const { POST: createSale } = await import("@/app/api/sales/route");
const { POST: createQuotation } = await import("@/app/api/quotations/route");
const { POST: issueQuotation } = await import("@/app/api/quotations/[quotationId]/issue/route");
const { POST: approveQuotation } = await import("@/app/api/quotations/[quotationId]/approve/route");
const { POST: cancelSale } = await import("@/app/api/sales/[saleId]/cancel/route");
const { POST: cancelTicket } = await import("@/app/api/tickets/[ticketId]/cancel/route");
const { POST: saveStorefront } = await import("@/app/api/storefront/route");
const { POST: saveItems } = await import("@/app/api/storefront/items/route");
const { POST: feedSummary } = await import("@/app/api/storefront/feed/route");
const { loadListings, refreshListings, resolvePublicStore } =
  await import("@/entities/storefront/server");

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

/** Un artículo de la vitrina: producto y calidad (Ajustes 9). */
const listing = (productId: string, loc = "main", condition = "good") =>
  firestore.raw(`publicListings/${WID}__${loc}__${productId}__${condition}`) ?? {};

function store(uid: string, extra: Record<string, unknown> = {}) {
  return saveStorefront(
    post("/api/storefront", uid, {
      storefront: {
        locationId: "main",
        title: "Charly Celulares",
        isOpen: true,
        whatsapp: "5512345678",
        message: null,
        publishMode: "all",
        ...extra,
      },
    }),
  );
}

/** Prende o apaga productos en la tienda de una ubicación (Existencias o Catálogo). */
function mark(
  uid: string,
  locationId: string,
  productIds: string[],
  published: boolean,
  condition: string | null = null,
) {
  return saveItems(
    post("/api/storefront/items", uid, {
      items: { locationId, productIds, published, condition },
    }),
  );
}

function sell(qty: number, extra: Record<string, unknown> = {}) {
  return createSale(
    post("/api/sales", "vendedor", {
      sale: {
        locationId: "main",
        origin: "quick",
        customerId: null,
        lines: [{ productId: "cable", condition: "good", qty, unitIds: [], unitPriceCents: 15000 }],
        paidCents: qty * 15000,
        method: "cash",
        ...extra,
      },
    }),
  );
}

beforeEach(() => {
  firestore = new FakeAdminFirestore();
  state.firestore = firestore;
  for (const uid of [WID, "primo", "vendedor", "ops", "tiaadmin"]) {
    firestore.seed(`users/${uid}`, { roles: [], status: "active", displayName: uid });
  }
  firestore.seed(W, { status: "active", name: "Charly", ownerId: WID, username: "cdr" });
  firestore.seed("usernames/cdr", { ownerId: WID });
  firestore.seed(`${W}/members/primo`, member({ main: "admin" }));
  firestore.seed(`${W}/members/vendedor`, member({ main: "ventas" }));
  firestore.seed(`${W}/members/ops`, member({ main: "operaciones" }));
  firestore.seed(`${W}/members/tiaadmin`, member({ tia: "admin" }));
  for (const id of ["tia", "papas"]) {
    firestore.seed(`${W}/branches/${id}`, {
      name: id === "tia" ? "Tía" : "Papás",
      status: "active",
      defaultPaymentMode: "consignment",
      archivedAt: null,
    });
  }
  firestore.seed(`${W}/products/laptop`, product("Laptop HP", { serialized: true }));
  firestore.seed(`${W}/products/cable`, product("Cable", { publicPriceCents: 20000 }));
  firestore.seed(`${W}/people/oficina`, {
    name: "Oficina Norte",
    phone: null,
    customer: true,
    customerLocationIds: ["main"],
    archivedAt: null,
  });
  firestore.seed(`${W}/customerLinks/main__oficina`, {
    personId: "oficina",
    locationId: "main",
    name: "Oficina Norte",
    phone: null,
    createdAt: 1,
    archivedAt: null,
  });
  firestore.seed(`${W}/tickets/t1`, {
    storefrontId: `${WID}__main`,
    locationId: "main",
    status: "delivered",
    customerName: "Lupita",
    customerPhone: "5512345678",
    note: null,
    lines: [{ productId: "cable", name: "Cable", qty: 2, priceCents: 12000 }],
    totalCents: 24000,
    createdAt: 1,
  });
});

describe("configurar y armar la vitrina", () => {
  it("admin o ventas abren su tienda; sale lo que hay con el precio de la ubicación", async () => {
    await seedStock();
    // En la principal la tienda vende al público (Fase 27): el preferente es de los clientes
    // marcados y no sale en la vitrina.
    firestore.seed(`${W}/productPricing/cable`, { directPriceCents: 12000, updatedAt: 1 });
    expect((await store("ops")).status).toBe(403);
    expect((await store("vendedor")).status).toBe(200);
    expect((await store("primo")).status).toBe(200);
    expect(listing("cable")).toMatchObject({
      qty: 5,
      priceCents: 20000,
      publicPriceCents: 20000,
      published: true,
    });
    expect(listing("laptop").qty).toBe(1);
    expect(listing("laptop").costCents).toBeUndefined();

    const found = await resolvePublicStore(firestore as never, "cdr", null);
    expect(found?.storefront.title).toBe("Charly Celulares");
    expect(found?.businessName).toBe("Charly");
    const visible = await loadListings(firestore as never, found!.storefront);
    expect(visible.map((row) => row.productId).sort()).toEqual(["cable", "laptop"]);
  });

  it("el resumen del catálogo para Meta y Google cuenta lo que no tiene precio o foto (Fase 23)", async () => {
    await seedStock();
    const summary = (uid: string) =>
      feedSummary(post("/api/storefront/feed", uid, { locationId: "main" }));
    expect(await (await summary("vendedor")).json()).toMatchObject({ isOpen: false, included: 0 });
    firestore.seed(`${W}/productPricing/cable`, { directPriceCents: 12000, updatedAt: 1 });
    await store("primo");
    // Ninguno tiene foto; la laptop además no tiene precio.
    expect(await (await summary("vendedor")).json()).toEqual({
      isOpen: true,
      included: 0,
      noPrice: 1,
      noImage: 1,
    });
    expect((await summary("ops")).status).toBe(403);
    expect((await summary("tiaadmin")).status).toBe(403);
  });

  it("vender hasta el mínimo deja la alerta de existencia baja (Fase 24)", async () => {
    await seedStock();
    expect((await sell(1)).status).toBe(201);
    expect(firestore.raw(`lowStockAlerts/${WID}__main__cable`)).toBeUndefined();
    expect((await sell(1)).status).toBe(201);
    expect(firestore.raw(`lowStockAlerts/${WID}__main__cable`)).toMatchObject({
      productName: "Cable",
      qty: 3,
      min: 3,
      emailedAt: null,
    });
  });

  it("la vitrina de antes (un artículo por producto) se rehace por calidad al abrir", async () => {
    await seedStock();
    await store("primo");
    firestore.seed(`publicListings/${WID}__main__cable`, { ...listing("cable"), qty: 99 });
    firestore.seed(`storefronts/${WID}__main`, {
      ...firestore.raw(`storefronts/${WID}__main`),
      listingsVersion: 1,
    });
    const found = await resolvePublicStore(firestore as never, "cdr", null);
    await refreshListings(firestore as never, found!.storefront);
    expect(firestore.raw(`publicListings/${WID}__main__cable`)).toBeUndefined();
    expect(listing("cable").qty).toBe(5);
    expect(firestore.raw(`storefronts/${WID}__main`)?.listingsVersion).toBe(4);
  });

  it("la principal sin tienda guardada sale cerrada, no 404", async () => {
    const found = await resolvePublicStore(firestore as never, "cdr", null);
    expect(found?.storefront).toMatchObject({ isOpen: false, locationId: "main" });
    expect(found?.businessName).toBe("Charly");
  });

  it("modo elegir sólo publica lo marcado; tras vender, la vitrina se pone al día", async () => {
    await seedStock();
    await store("primo", { publishMode: "selected" });
    expect(listing("cable").published).toBe(false);
    expect((await mark("primo", "main", ["cable"], true)).status).toBe(200);
    expect(listing("cable").published).toBe(true);
    expect(listing("laptop").published).toBe(false);

    await sell(2);
    const found = await resolvePublicStore(firestore as never, "cdr", null);
    await refreshListings(firestore as never, found!.storefront);
    expect(listing("cable").qty).toBe(3);
  });

  it("lo que se apagó en el catálogo antes de la séptima tanda sigue oculto en la principal", async () => {
    await seedStock();
    firestore.seed(
      `${W}/products/laptop`,
      product("Laptop HP", { serialized: true, onlineVisible: false }),
    );
    await store("primo");
    expect(listing("laptop")).toMatchObject({ qty: 1, published: false });
    // Marcarlo en el Catálogo manda sobre lo de antes.
    await mark("primo", "main", ["laptop"], true);
    expect(listing("laptop").published).toBe(true);
    const found = await resolvePublicStore(firestore as never, "cdr", null);
    const visible = await loadListings(firestore as never, found!.storefront);
    expect(visible.map((row) => row.productId).sort()).toEqual(["cable", "laptop"]);
  });

  it("marcar en línea es de admin o ventas de esa ubicación", async () => {
    expect((await mark("vendedor", "main", ["cable"], false)).status).toBe(200);
    expect((await mark("ops", "main", ["cable"], false)).status).toBe(403);
    expect((await mark("tiaadmin", "main", ["cable"], false)).status).toBe(403);
    // Sin tienda guardada se marca igual: queda cerrada hasta que se configure.
    expect(firestore.raw(`storefronts/${WID}__main`)).toMatchObject({
      isOpen: false,
      items: { cable: { published: false } },
    });
  });

  it("guardar la tienda sólo rehace lo que cambió; cambiar el modo la rehace entera", async () => {
    await seedStock();
    await store("primo");
    // Marca en la vitrina: si el guardado la reescribe, desaparece.
    firestore.seed(`publicListings/${WID}__main__laptop__good`, { ...listing("laptop"), marca: 1 });

    await mark("primo", "main", ["cable"], false);
    expect(listing("cable").published).toBe(false);
    expect(listing("laptop").marca).toBe(1);
    // Guardar la configuración no pisa lo marcado.
    await store("primo", { title: "Otro nombre" });
    expect(firestore.raw(`storefronts/${WID}__main`)?.items).toMatchObject({
      cable: { published: false },
    });

    // El precio ya no viaja en la tienda: cambiar el de Existencias lo recoge la vitrina al abrirse.
    firestore.seed(`${W}/locationPrices/main__cable`, {
      locationId: "main",
      productId: "cable",
      priceCents: 13000,
      updatedAt: Date.now() + 1,
    });
    const found = await resolvePublicStore(firestore as never, "cdr", null);
    await refreshListings(firestore as never, found!.storefront);
    expect(listing("cable").priceCents).toBe(13000);

    await store("primo", { publishMode: "selected" });
    expect(listing("laptop").marca).toBeUndefined();
    expect(listing("laptop").published).toBe(false);
  });

  it("cada punto pide su dirección única", async () => {
    const branch = (uid: string, locationId: string, branchSlug: string | null) =>
      saveStorefront(
        post("/api/storefront", uid, {
          storefront: {
            locationId,
            branchSlug,
            title: "Tienda",
            isOpen: true,
            whatsapp: null,
            message: null,
            publishMode: "all",
          },
        }),
      );
    expect((await branch("tiaadmin", "tia", null)).status).toBe(400);
    expect((await branch("tiaadmin", "tia", "tia-charly")).status).toBe(200);
    expect((await branch("tiaadmin", "papas", "x-y")).status).toBe(403);
    expect((await branch(WID, "papas", "tia-charly")).status).toBe(409);
    expect((await resolvePublicStore(firestore as never, "cdr", "tia-charly"))?.locationName).toBe(
      "Tía",
    );
    expect(await resolvePublicStore(firestore as never, "cdr", "nada")).toBeNull();
  });

  it("sin dominio propio activo, la ruta en el dominio no cambia (1.2.6)", async () => {
    expect((await store("primo", { domainPath: "tienda" })).status).toBe(200);
    expect(firestore.raw(`storefronts/${WID}__main`)?.domainPath).toBeNull();
    firestore.seed(`storefronts/${WID}__main`, {
      ...firestore.raw(`storefronts/${WID}__main`),
      domainPath: "vieja",
    });
    expect((await store("primo", { domainPath: null })).status).toBe(200);
    expect(firestore.raw(`storefronts/${WID}__main`)?.domainPath).toBe("vieja");
  });

  it("la ruta en el dominio es de la principal y no puede tapar rutas del sistema", async () => {
    firestore.seed("domains/cdr.com", { workspaceId: WID, status: "active" });
    expect((await store("primo", { domainPath: "login" })).status).toBe(400);
    expect((await store("primo", { domainPath: "Mi Tienda" })).status).toBe(400);
    expect((await store("primo", { domainPath: "tienda" })).status).toBe(200);
    expect(firestore.raw(`storefronts/${WID}__main`)?.domainPath).toBe("tienda");
    expect((await resolvePublicStore(firestore as never, "cdr", null))?.domainPath).toBe("tienda");
    // Un punto no tiene ruta propia pero hereda la de la principal (sin botón de iniciar sesión).
    const branch = await saveStorefront(
      post("/api/storefront", "tiaadmin", {
        storefront: {
          locationId: "tia",
          branchSlug: "tia-charly",
          domainPath: "otra",
          title: "Tienda",
          isOpen: true,
          whatsapp: null,
          message: null,
          publishMode: "all",
        },
      }),
    );
    expect(branch.status).toBe(200);
    expect(firestore.raw(`storefronts/${WID}__tia`)?.domainPath).toBeNull();
    expect((await resolvePublicStore(firestore as never, "cdr", "tia-charly"))?.domainPath).toBe(
      "tienda",
    );
    // Sin ruta, todo como antes.
    expect((await store("primo", { domainPath: null })).status).toBe(200);
    expect((await resolvePublicStore(firestore as never, "cdr", null))?.domainPath).toBeNull();
  });
});

describe("tienda de un punto (Ajustes 5)", () => {
  it("usa el precio del punto y ofrece las condiciones que elige", async () => {
    const stock = (condition: string, qty: number) =>
      firestore.seed(`${W}/stock/cable__${condition}__tia`, {
        productId: "cable",
        condition,
        locationId: "tia",
        qty,
        updatedAt: 1,
      });
    stock("good", 2);
    stock("parts", 3);
    firestore.seed(`${W}/locationPrices/tia__cable`, {
      locationId: "tia",
      productId: "cable",
      priceCents: 18000,
      updatedAt: 1,
    });
    const save = (conditions?: string[]) =>
      saveStorefront(
        post("/api/storefront", "tiaadmin", {
          storefront: {
            locationId: "tia",
            branchSlug: "tia-charly",
            title: "Tienda",
            isOpen: true,
            whatsapp: null,
            message: null,
            publishMode: "all",
            ...(conditions ? { conditions } : {}),
          },
        }),
      );
    // Apagado en el catálogo de antes: el catálogo ya no apaga a los puntos.
    firestore.seed(
      `${W}/products/cable`,
      product("Cable", { publicPriceCents: 20000, onlineVisible: false }),
    );
    expect((await save()).status).toBe(200);
    expect(listing("cable", "tia")).toMatchObject({ qty: 2, priceCents: 18000, published: true });
    await mark("tiaadmin", "tia", ["cable"], false);
    expect(listing("cable", "tia").published).toBe(false);
    expect((await save(["good", "parts"])).status).toBe(200);
    // Un artículo por calidad (Ajustes 9): la de piezas sale aparte, al precio de la buena
    // mientras no tenga el suyo y sin el público tachado.
    expect(listing("cable", "tia")).toMatchObject({
      qty: 2,
      condition: "good",
      priceCents: 18000,
      publicPriceCents: 20000,
    });
    expect(listing("cable", "tia", "parts")).toMatchObject({
      qty: 3,
      condition: "parts",
      priceCents: 18000,
      publicPriceCents: null,
      published: false,
    });
    firestore.seed(`${W}/locationPrices/tia__cable__parts`, {
      locationId: "tia",
      productId: "cable",
      condition: "parts",
      priceCents: 6000,
      updatedAt: 1,
    });
    await mark("tiaadmin", "tia", ["cable"], true, "parts");
    expect(listing("cable", "tia", "parts")).toMatchObject({ priceCents: 6000, published: true });
    expect(listing("cable", "tia").published).toBe(false);
    expect((await save([])).status).toBe(400);
  });
});

describe("ticket → venta o cotización", () => {
  it("la venta del ticket queda ligada una sola vez", async () => {
    await seedStock();
    const response = await sell(2, { ticketId: "t1" });
    expect(response.status).toBe(201);
    const { saleId } = await response.json();
    expect(firestore.raw(`${W}/sales/${saleId}`)?.origin).toBe("ticket");
    expect(firestore.raw(`${W}/sales/${saleId}`)?.originId).toBe("t1");
    expect(firestore.raw(`${W}/tickets/t1`)?.saleId).toBe(saleId);
    expect((await sell(1, { ticketId: "t1" })).status).toBe(409);
  });

  it("convertir a cotización liga el ticket", async () => {
    const response = await createQuotation(
      post("/api/quotations", "vendedor", {
        quotation: {
          locationId: "main",
          customerId: "oficina",
          lines: [
            { kind: "product", productId: "cable", condition: "good", qty: 2, unitPriceCents: 1 },
          ],
          discountPct: 0,
          discountReason: null,
          validDays: 15,
          terms: null,
          notes: null,
          ticketId: "t1",
        },
      }),
    );
    expect(response.status).toBe(201);
    const { quotationId } = await response.json();
    expect(firestore.raw(`${W}/tickets/t1`)?.quotationId).toBe(quotationId);
    expect(firestore.raw(`${W}/quotations/${quotationId}`)?.ticketId).toBe("t1");
  });
});

describe("un solo camino por ticket (no descuenta dos veces)", () => {
  const params = <T>(value: T) => ({ params: Promise.resolve(value) }) as never;
  const ticket = (id = "t2") => firestore.raw(`${W}/tickets/${id}`) ?? {};
  const quotation = (id: string) => firestore.raw(`${W}/quotations/${id}`) ?? {};
  const cableStock = () => firestore.raw(`${W}/stock/cable__good__main`)?.qty;

  beforeEach(() => {
    firestore.seed(`${W}/tickets/t2`, {
      storefrontId: `${WID}__main`,
      locationId: "main",
      status: "ready",
      customerName: "Lupita",
      customerPhone: "5512345678",
      note: null,
      lines: [{ productId: "cable", name: "Cable", qty: 2, priceCents: 12000 }],
      totalCents: 24000,
      createdAt: 2,
    });
  });

  /** Cotización emitida de `qty` cables, ligada al ticket t2. */
  async function quoteTicket(qty: number) {
    const response = await createQuotation(
      post("/api/quotations", "vendedor", {
        quotation: {
          locationId: "main",
          customerId: "oficina",
          lines: [
            { kind: "product", productId: "cable", condition: "good", qty, unitPriceCents: 15000 },
          ],
          discountPct: 0,
          discountReason: null,
          validDays: 15,
          terms: null,
          notes: null,
          ticketId: "t2",
        },
      }),
    );
    expect(response.status).toBe(201);
    const { quotationId } = (await response.json()) as { quotationId: string };
    const issued = await issueQuotation(
      post(`/api/quotations/${quotationId}/issue`, "vendedor", {}),
      params({ quotationId }),
    );
    expect(issued.status).toBe(200);
    return quotationId;
  }

  function approve(quotationId: string, extra: Record<string, unknown> = {}) {
    return approveQuotation(
      post(`/api/quotations/${quotationId}/approve`, "vendedor", extra),
      params({ quotationId }),
    );
  }

  function cancel(uid: string, ticketId = "t2") {
    return cancelTicket(post(`/api/tickets/${ticketId}/cancel`, uid, {}), params({ ticketId }));
  }

  it("con cotización no se vende directo; al aprobarla el ticket queda ligado a la venta", async () => {
    await seedStock();
    const quotationId = await quoteTicket(2);
    expect((await sell(2, { ticketId: "t2" })).status).toBe(409);
    expect(cableStock()).toBe(5);

    const approved = await approve(quotationId);
    expect(approved.status).toBe(200);
    const { saleId } = (await approved.json()) as { saleId: string };
    expect(ticket().saleId).toBe(saleId);
    expect(ticket().status).toBe("ready");
    expect(cableStock()).toBe(3);
    // Ya ligado: ni otra venta ni otra cotización.
    expect((await sell(1, { ticketId: "t2" })).status).toBe(409);
    expect(cableStock()).toBe(3);
  });

  it("con venta directa ya no se cotiza", async () => {
    await seedStock();
    expect((await sell(2, { ticketId: "t2" })).status).toBe(201);
    const response = await createQuotation(
      post("/api/quotations", "vendedor", {
        quotation: {
          locationId: "main",
          customerId: "oficina",
          lines: [
            { kind: "product", productId: "cable", condition: "good", qty: 1, unitPriceCents: 1 },
          ],
          discountPct: 0,
          discountReason: null,
          validDays: 15,
          terms: null,
          notes: null,
          ticketId: "t2",
        },
      }),
    );
    expect(response.status).toBe(409);
  });

  it("vender para entregar deja el ticket entregado con su venta", async () => {
    await seedStock();
    const response = await sell(2, { ticketId: "t2", deliverTicket: true });
    expect(response.status).toBe(201);
    const { saleId } = (await response.json()) as { saleId: string };
    expect(ticket()).toMatchObject({ status: "delivered", saleId, updatedByName: "vendedor" });
  });

  it("aprobar para entregar exige que alcance y que siga vigente", async () => {
    await seedStock();
    const short = await quoteTicket(6);
    expect((await approve(short, { deliverTicket: true })).status).toBe(409);
    expect(quotation(short).status).toBe("sent");
    expect(ticket().saleId).toBeUndefined();
    expect(cableStock()).toBe(5);

    firestore.seed(`${W}/tickets/t2`, { ...ticket(), quotationId: null });
    const expired = await quoteTicket(2);
    firestore.seed(`${W}/quotations/${expired}`, { ...quotation(expired), validUntil: 1 });
    expect((await approve(expired, { deliverTicket: true })).status).toBe(409);
    expect(cableStock()).toBe(5);
  });

  it("aprobar y entregar descuenta una vez y cierra el ticket", async () => {
    await seedStock();
    const quotationId = await quoteTicket(2);
    const response = await approve(quotationId, { deliverTicket: true });
    expect(response.status).toBe(200);
    const { saleId } = (await response.json()) as { saleId: string };
    expect(ticket()).toMatchObject({ status: "delivered", saleId, quotationId });
    expect(quotation(quotationId).status).toBe("approved");
    expect(cableStock()).toBe(3);
  });

  it("cancelar el ticket rechaza su cotización pendiente; con venta no se cancela", async () => {
    await seedStock();
    const quotationId = await quoteTicket(2);
    expect((await cancel("ops")).status).toBe(403);
    expect((await cancel("vendedor")).status).toBe(200);
    expect(ticket().status).toBe("cancelled");
    expect(quotation(quotationId)).toMatchObject({ status: "rejected" });
    expect(String(quotation(quotationId).rejectReason)).toContain("Se canceló el ticket");
    expect((await approve(quotationId)).status).toBe(409);

    firestore.seed(`${W}/tickets/t3`, { ...ticket(), status: "ready", quotationId: null });
    expect((await sell(1, { ticketId: "t3" })).status).toBe(201);
    expect((await cancel("vendedor", "t3")).status).toBe(409);
    expect(ticket("t3").status).toBe("ready");
  });

  it("la principal no cancela el ticket de un punto; su admin sí (1-dic-2026)", async () => {
    firestore.seed(`${W}/tickets/tp`, {
      ...ticket(),
      storefrontId: `${WID}__tia`,
      locationId: "tia",
      status: "new",
      saleId: null,
      quotationId: null,
    });
    expect((await cancel("primo", "tp")).status).toBe(403);
    expect((await cancel("vendedor", "tp")).status).toBe(403);
    expect(ticket("tp").status).toBe("new");
    expect((await cancel("tiaadmin", "tp")).status).toBe(200);
    expect(ticket("tp").status).toBe("cancelled");
  });

  it("cancelar la venta suelta el ticket; si ya estaba entregado vuelve a «listo»", async () => {
    await seedStock();
    const response = await sell(2, { ticketId: "t2", deliverTicket: true });
    const { saleId } = (await response.json()) as { saleId: string };
    const cancelled = await cancelSale(
      post(`/api/sales/${saleId}/cancel`, "primo", { reason: "No pasó por él" }),
      params({ saleId }),
    );
    expect(cancelled.status).toBe(200);
    expect(ticket()).toMatchObject({ status: "ready", saleId: null });
    expect(cableStock()).toBe(5);
    // Suelto, ya se puede cancelar desde el tablero o venderse otra vez.
    expect((await sell(2, { ticketId: "t2" })).status).toBe(201);
  });
});
