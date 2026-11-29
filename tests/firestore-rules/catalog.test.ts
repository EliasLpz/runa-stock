import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { afterAll, afterEach, beforeAll, beforeEach, describe, it } from "vitest";
import { asUser, createRulesTestEnv, seedDoc, userDoc, workspaceDoc } from "./helpers";

/**
 * Fase 3 · catálogo. Escenario de Charly: el primo es admin de la principal, "ops" recibe en la
 * principal, "vendedor" es ventas en la principal, la mamá vende en el punto "papas" y la tía es
 * operaciones en el punto "tia".
 */
const WID = "charly";

function member(uid: string, access: Record<string, string>, extra: Record<string, unknown> = {}) {
  return {
    uid,
    email: `${uid}@test.mx`,
    displayName: null,
    status: "active",
    access,
    locationIds: Object.keys(access),
    workspaceStatus: "active",
    suspendedLocations: [],
    invitedBy: WID,
    joinedAt: 1,
    ...extra,
  };
}

function product(uid: string, overrides: Record<string, unknown> = {}) {
  return {
    name: "Laptop HP",
    brand: "HP",
    model: "240 G8",
    category: "Laptops",
    barcodes: [],
    supplierId: null,
    images: [],
    publicPriceCents: 650000,
    serialized: true,
    notes: null,
    createdAt: 1,
    createdBy: uid,
    updatedAt: null,
    archivedAt: null,
    ...overrides,
  };
}

function customer(uid: string, locationId: string, overrides: Record<string, unknown> = {}) {
  return {
    name: "Don Pepe",
    phone: "5512345678",
    email: null,
    notes: null,
    locationId,
    createdAt: 1,
    createdBy: uid,
    archivedAt: null,
    ...overrides,
  };
}

const PRODUCT = `workspaces/${WID}/products/p1`;
const PRICING = `workspaces/${WID}/productPricing/p1`;

describe("Fase 3 · catálogo y clientes", () => {
  let env: RulesTestEnvironment;

  beforeAll(async () => {
    env = await createRulesTestEnv();
  });
  afterAll(async () => {
    await env.cleanup();
  });
  afterEach(async () => {
    await env.clearFirestore();
  });

  beforeEach(async () => {
    for (const uid of [WID, "primo", "ops", "vendedor", "mama", "tia", "extrano"]) {
      await seedDoc(env, `users/${uid}`, userDoc(uid));
    }
    await seedDoc(env, `workspaces/${WID}`, workspaceDoc(WID, { status: "active" }));
    await seedDoc(env, `workspaces/${WID}/members/primo`, member("primo", { main: "admin" }));
    await seedDoc(env, `workspaces/${WID}/members/ops`, member("ops", { main: "operaciones" }));
    await seedDoc(
      env,
      `workspaces/${WID}/members/vendedor`,
      member("vendedor", { main: "ventas" }),
    );
    await seedDoc(env, `workspaces/${WID}/members/mama`, member("mama", { papas: "ventas" }));
    await seedDoc(env, `workspaces/${WID}/members/tia`, member("tia", { tia: "operaciones" }));
    await seedDoc(env, PRODUCT, product(WID, { barcodes: ["7501"] }));
    await seedDoc(env, PRICING, { directPriceCents: 700000, updatedAt: 1, updatedBy: WID });
    await seedDoc(env, `workspaces/${WID}/productCosts/p1`, { avgCostCents: 450000, updatedAt: 1 });
  });

  describe("productos y precios", () => {
    it("un vendedor de punto lee productos y no lee productPricing ni costos", async () => {
      const db = asUser(env, "mama");
      await assertSucceeds(getDoc(doc(db, PRODUCT)));
      await assertSucceeds(getDocs(collection(db, `workspaces/${WID}/products`)));
      await assertFails(getDoc(doc(db, PRICING)));
      await assertFails(getDoc(doc(db, `workspaces/${WID}/productCosts/p1`)));
    });

    it("ventas de la principal lee el precio directo pero no el costo", async () => {
      const db = asUser(env, "vendedor");
      await assertSucceeds(getDoc(doc(db, PRICING)));
      await assertFails(getDoc(doc(db, `workspaces/${WID}/productCosts/p1`)));
    });

    it("el admin de la principal lee el costo; nadie lo escribe desde el cliente", async () => {
      const db = asUser(env, "primo");
      await assertSucceeds(getDoc(doc(db, `workspaces/${WID}/productCosts/p1`)));
      await assertFails(
        setDoc(doc(asUser(env, WID), `workspaces/${WID}/productCosts/p1`), { avgCostCents: 1 }),
      );
    });

    it("operaciones de la principal no ve el precio directo", async () => {
      await assertFails(getDoc(doc(asUser(env, "ops"), PRICING)));
    });

    it("admin y operaciones de la principal dan de alta productos sin códigos", async () => {
      await assertSucceeds(
        setDoc(doc(asUser(env, "primo"), `workspaces/${WID}/products/p2`), product("primo")),
      );
      await assertSucceeds(
        setDoc(doc(asUser(env, "ops"), `workspaces/${WID}/products/p3`), product("ops")),
      );
      await assertFails(
        setDoc(
          doc(asUser(env, "primo"), `workspaces/${WID}/products/p4`),
          product("primo", { barcodes: ["123"] }),
        ),
      );
    });

    it("ventas o un punto no editan el catálogo", async () => {
      await assertFails(
        setDoc(doc(asUser(env, "vendedor"), `workspaces/${WID}/products/p2`), product("vendedor")),
      );
      await assertFails(updateDoc(doc(asUser(env, "mama"), PRODUCT), { name: "Otro" }));
    });

    it("el cliente no toca los códigos de un producto existente", async () => {
      await assertSucceeds(updateDoc(doc(asUser(env, "ops"), PRODUCT), { name: "Laptop" }));
      await assertFails(updateDoc(doc(asUser(env, "ops"), PRODUCT), { barcodes: [] }));
    });

    it("precio en centavos enteros y como máximo 6 fotos", async () => {
      const db = asUser(env, "primo");
      await assertFails(updateDoc(doc(db, PRODUCT), { publicPriceCents: 12.5 }));
      await assertFails(updateDoc(doc(db, PRODUCT), { publicPriceCents: -1 }));
      await assertFails(
        updateDoc(doc(db, PRODUCT), { images: ["1", "2", "3", "4", "5", "6", "7"] }),
      );
      await assertSucceeds(updateDoc(doc(db, PRODUCT), { archivedAt: 5, updatedAt: 5 }));
    });

    it("'se vende en línea' es un sí o no del catálogo", async () => {
      await assertSucceeds(
        updateDoc(doc(asUser(env, "ops"), PRODUCT), { onlineVisible: false, updatedAt: 6 }),
      );
      await assertFails(updateDoc(doc(asUser(env, "ops"), PRODUCT), { onlineVisible: "no" }));
      await assertFails(updateDoc(doc(asUser(env, "vendedor"), PRODUCT), { onlineVisible: true }));
    });

    it("ventas de la principal pone el precio directo; operaciones no", async () => {
      await assertSucceeds(
        setDoc(doc(asUser(env, "vendedor"), PRICING), {
          directPriceCents: 720000,
          updatedAt: 2,
          updatedBy: "vendedor",
        }),
      );
      await assertFails(
        setDoc(doc(asUser(env, "ops"), PRICING), {
          directPriceCents: 1,
          updatedAt: 2,
          updatedBy: "ops",
        }),
      );
      await assertFails(
        setDoc(doc(asUser(env, "vendedor"), PRICING), {
          directPriceCents: 1,
          avgCostCents: 1,
          updatedAt: 2,
          updatedBy: "vendedor",
        }),
      );
    });

    it("el índice de códigos es sólo de servidor", async () => {
      await seedDoc(env, `workspaces/${WID}/barcodeIndex/7501`, { productId: "p1" });
      await assertFails(getDoc(doc(asUser(env, WID), `workspaces/${WID}/barcodeIndex/7501`)));
      await assertFails(
        setDoc(doc(asUser(env, WID), `workspaces/${WID}/barcodeIndex/9999`), { productId: "p1" }),
      );
    });

    it("alguien de fuera o con la bodega suspendida no lee el catálogo", async () => {
      await assertFails(getDoc(doc(asUser(env, "extrano"), PRODUCT)));
      await seedDoc(
        env,
        `workspaces/${WID}/members/mama`,
        member("mama", { papas: "ventas" }, { workspaceStatus: "suspended" }),
      );
      await assertFails(getDoc(doc(asUser(env, "mama"), PRODUCT)));
    });
  });

  describe("proveedores", () => {
    const supplier = {
      name: "Steren",
      type: "vendor",
      contact: null,
      notes: null,
      createdAt: 1,
      archivedAt: null,
    };

    it("la principal los ve; un punto no", async () => {
      await seedDoc(env, `workspaces/${WID}/suppliers/s1`, supplier);
      await assertSucceeds(getDoc(doc(asUser(env, "vendedor"), `workspaces/${WID}/suppliers/s1`)));
      await assertFails(getDoc(doc(asUser(env, "mama"), `workspaces/${WID}/suppliers/s1`)));
    });

    it("admin y operaciones de la principal los dan de alta con tipo válido", async () => {
      await assertSucceeds(
        setDoc(doc(asUser(env, "ops"), `workspaces/${WID}/suppliers/s2`), supplier),
      );
      await assertFails(
        setDoc(doc(asUser(env, "vendedor"), `workspaces/${WID}/suppliers/s3`), supplier),
      );
      await assertFails(
        setDoc(doc(asUser(env, "primo"), `workspaces/${WID}/suppliers/s4`), {
          ...supplier,
          type: "otro",
        }),
      );
    });

    it("guardan teléfono, correo y dirección, con tope de tamaño", async () => {
      const db = asUser(env, "ops");
      const detailed = {
        ...supplier,
        contact: "Mostrador",
        phone: "5512345678",
        email: "ventas@proveedor.com",
        address: "Calle 1 #23, Centro",
      };
      await assertSucceeds(setDoc(doc(db, `workspaces/${WID}/suppliers/s5`), detailed));
      await assertFails(
        setDoc(doc(db, `workspaces/${WID}/suppliers/s6`), {
          ...detailed,
          address: "x".repeat(201),
        }),
      );
      await assertFails(
        setDoc(doc(db, `workspaces/${WID}/suppliers/s7`), { ...detailed, rfc: "XAXX010101000" }),
      );
    });
  });

  describe("clientes por ubicación", () => {
    it("dirección y descuento acordado: porcentaje entero de 0 a 100", async () => {
      const db = asUser(env, "mama");
      const path = (id: string) => doc(db, `workspaces/${WID}/customers/${id}`);
      const base = customer("mama", "papas", { address: "Av. Siempre Viva 742" });
      await assertSucceeds(
        setDoc(path("d1"), { ...base, discountPct: 10, discountReason: "Cliente frecuente" }),
      );
      await assertSucceeds(
        setDoc(path("d2"), { ...base, discountPct: null, discountReason: null }),
      );
      await assertFails(setDoc(path("d3"), { ...base, discountPct: 120 }));
      await assertFails(setDoc(path("d4"), { ...base, discountPct: 12.5 }));
      await assertFails(setDoc(path("d5"), { ...base, discountReason: "x".repeat(81) }));
    });

    it("la mamá da de alta y lista los clientes de su punto, no los de otro", async () => {
      const db = asUser(env, "mama");
      await assertSucceeds(
        setDoc(doc(db, `workspaces/${WID}/customers/c1`), customer("mama", "papas")),
      );
      await assertFails(setDoc(doc(db, `workspaces/${WID}/customers/c2`), customer("mama", "tia")));
      await assertSucceeds(
        getDocs(
          query(collection(db, `workspaces/${WID}/customers`), where("locationId", "==", "papas")),
        ),
      );
      await assertFails(getDocs(collection(db, `workspaces/${WID}/customers`)));
    });

    it("operaciones de un punto no maneja clientes", async () => {
      await assertFails(
        setDoc(doc(asUser(env, "tia"), `workspaces/${WID}/customers/c3`), customer("tia", "tia")),
      );
    });

    it("el admin de la principal ve todos los clientes; nadie cambia su ubicación", async () => {
      await seedDoc(env, `workspaces/${WID}/customers/c1`, customer("mama", "papas"));
      await assertSucceeds(
        getDocs(collection(asUser(env, "primo"), `workspaces/${WID}/customers`)),
      );
      await assertSucceeds(
        updateDoc(doc(asUser(env, "mama"), `workspaces/${WID}/customers/c1`), { name: "Pepe" }),
      );
      await assertFails(
        updateDoc(doc(asUser(env, "mama"), `workspaces/${WID}/customers/c1`), {
          locationId: "main",
        }),
      );
    });
  });
});
