// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authedRequest, createFakeAdminAuth, FakeAdminFirestore } from "./fake-admin";

/**
 * Séptima tanda · clientes en varias ubicaciones. Una persona es una ficha del Directorio y cada
 * lugar donde compra tiene su vínculo. Un punto no ve el Directorio, pero si da de alta un teléfono
 * que ya existe se le suma esa ficha (con su nombre) en vez de duplicarla. "primo" es admin de la
 * principal, "vendedor" vende ahí, "tiaventas" vende en el punto "tia" y "tiaops" opera en él.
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

const { POST: register } = await import("@/app/api/customers/route");
const { POST: createSale } = await import("@/app/api/sales/route");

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

const input = (name: string, phone: string, extra: Record<string, unknown> = {}) => ({
  name,
  phone,
  email: "",
  address: "",
  location: null,
  notes: "",
  discountPct: "",
  discountReason: "",
  ...extra,
});

function post(uid: string, body: Record<string, unknown>) {
  return register(
    authedRequest("http://localhost/api/customers", {
      uid,
      body: { workspaceId: WID, personId: null, ...body },
    }),
  );
}

const people = () => firestore.list(`${W}/people`);
const links = () => firestore.list(`${W}/customerLinks`);

beforeEach(() => {
  firestore = new FakeAdminFirestore();
  state.firestore = firestore;
  for (const uid of [WID, "primo", "vendedor", "tiaventas", "tiaops"]) {
    firestore.seed(`users/${uid}`, { roles: [], status: "active", displayName: uid });
  }
  firestore.seed(W, { status: "active", name: "Charly", ownerId: WID });
  firestore.seed(`${W}/members/primo`, member({ main: "admin" }));
  firestore.seed(`${W}/members/vendedor`, member({ main: "ventas" }));
  firestore.seed(`${W}/members/tiaventas`, member({ tia: "ventas" }));
  firestore.seed(`${W}/members/tiaops`, member({ tia: "operaciones" }));
  firestore.seed(`${W}/branches/tia`, {
    name: "Tía",
    status: "active",
    defaultPaymentMode: "consignment",
    archivedAt: null,
  });
});

describe("POST /api/customers", () => {
  it("da de alta una ficha nueva y su vínculo en el punto", async () => {
    const response = await post("tiaventas", {
      locationId: "tia",
      input: input("Lupita Gómez", "55 1234 5678", { discountPct: "10", discountReason: "Vecina" }),
    });
    expect(response.status).toBe(201);
    const result = await response.json();
    expect(result).toMatchObject({ linked: false, name: "Lupita Gómez" });
    const person = firestore.raw(`${W}/people/${result.customerId}`);
    expect(person).toMatchObject({
      customer: true,
      customerLocationIds: ["tia"],
      phoneKey: "5512345678",
    });
    expect(firestore.raw(`${W}/customerLinks/tia__${result.customerId}`)).toMatchObject({
      personId: result.customerId,
      locationId: "tia",
      name: "Lupita Gómez",
      discountPct: 10,
      discountReason: "Vecina",
    });
  });

  it("un teléfono que ya existe suma la ubicación a esa ficha, con su nombre", async () => {
    const first = await (
      await post("vendedor", { locationId: "main", input: input("Lupita Gómez", "5512345678") })
    ).json();
    const second = await post("tiaventas", {
      locationId: "tia",
      // Otro nombre y otro formato del mismo número: es la misma persona.
      input: input("Lupe", "(55) 1234-5678", { email: "lupe@example.com" }),
    });
    expect(second.status).toBe(201);
    expect(await second.json()).toMatchObject({
      customerId: first.customerId,
      linked: true,
      name: "Lupita Gómez",
    });
    expect(people()).toHaveLength(1);
    expect(firestore.raw(`${W}/people/${first.customerId}`)?.customerLocationIds).toEqual([
      "main",
      "tia",
    ]);
    // Cada lugar con sus datos; el nombre es el de la ficha.
    expect(firestore.raw(`${W}/customerLinks/tia__${first.customerId}`)).toMatchObject({
      name: "Lupita Gómez",
      email: "lupe@example.com",
    });
    expect(firestore.raw(`${W}/customerLinks/main__${first.customerId}`)?.email).toBeNull();
  });

  it("reconoce las fichas de antes por su teléfono escrito igual", async () => {
    firestore.seed(`${W}/people/vieja`, {
      name: "Don Chema",
      phone: "5598765432",
      customer: true,
      customerLocationId: "main",
      archivedAt: null,
    });
    const response = await post("tiaventas", {
      locationId: "tia",
      input: input("José María", "5598765432"),
    });
    expect(await response.json()).toMatchObject({ customerId: "vieja", linked: true });
    expect(firestore.raw(`${W}/people/vieja`)?.customerLocationIds).toEqual(["main", "tia"]);
  });

  it("dar de alta otra vez en el mismo lugar no duplica y desarchiva", async () => {
    const first = await (
      await post("tiaventas", { locationId: "tia", input: input("Lupita", "5512345678") })
    ).json();
    firestore.seed(`${W}/customerLinks/tia__${first.customerId}`, {
      ...firestore.raw(`${W}/customerLinks/tia__${first.customerId}`),
      archivedAt: 5,
    });
    await post("tiaventas", { locationId: "tia", input: input("Lupita", "5512345678") });
    expect(links()).toHaveLength(1);
    expect(firestore.raw(`${W}/customerLinks/tia__${first.customerId}`)?.archivedAt).toBeNull();
  });

  it("sin teléfono siempre es ficha nueva", async () => {
    await post("tiaventas", { locationId: "tia", input: input("Sin tel", "") });
    await post("tiaventas", { locationId: "tia", input: input("Sin tel", "") });
    expect(people()).toHaveLength(2);
  });

  it("operaciones no da de alta clientes, ni nadie fuera de su ubicación", async () => {
    expect(
      (await post("tiaops", { locationId: "tia", input: input("X", "5511111111") })).status,
    ).toBe(403);
    expect(
      (await post("tiaventas", { locationId: "main", input: input("X", "5511111111") })).status,
    ).toBe(403);
    expect(people()).toHaveLength(0);
  });

  it("elegir la ficha del Directorio es sólo del admin de la principal", async () => {
    firestore.seed(`${W}/people/proveedor`, {
      name: "Distribuidora Sur",
      phone: null,
      customer: false,
      supplier: true,
      archivedAt: null,
    });
    expect(
      (
        await post("vendedor", {
          locationId: "main",
          personId: "proveedor",
          input: input("x", ""),
        })
      ).status,
    ).toBe(403);
    const response = await post("primo", {
      locationId: "tia",
      personId: "proveedor",
      input: input("x", ""),
    });
    expect(await response.json()).toMatchObject({
      customerId: "proveedor",
      linked: false,
      name: "Distribuidora Sur",
    });
    expect(firestore.raw(`${W}/people/proveedor`)).toMatchObject({
      customer: true,
      supplier: true,
      customerLocationIds: ["tia"],
    });
  });

  it("un punto que no existe no recibe clientes", async () => {
    const response = await post("primo", { locationId: "fantasma", input: input("X", "") });
    expect(response.status).toBe(404);
  });
});

describe("venta con cliente", () => {
  it("un punto sólo vende a sus clientes", async () => {
    const lupita = await (
      await post("vendedor", { locationId: "main", input: input("Lupita", "5512345678") })
    ).json();
    const response = await createSale(
      authedRequest("http://localhost/api/sales", {
        uid: "tiaventas",
        body: {
          workspaceId: WID,
          sale: {
            locationId: "tia",
            origin: "quick",
            customerId: lupita.customerId,
            lines: [
              { productId: "cable", condition: "good", qty: 1, unitIds: [], unitPriceCents: 100 },
            ],
            paidCents: 100,
            method: "cash",
          },
        },
      }),
    );
    // Lupita es cliente de la principal, no de "tia": para el punto no existe.
    expect(response.status).toBe(404);
    expect((await response.json()).error).toBe("El cliente no existe");
  });
});
