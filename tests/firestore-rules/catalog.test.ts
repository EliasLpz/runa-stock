import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { collection, doc, getDoc, getDocs, setDoc, updateDoc } from "firebase/firestore";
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

const PRODUCT = `workspaces/${WID}/products/p1`;
const PRICING = `workspaces/${WID}/productPricing/p1`;

describe("Fase 3 · catálogo", () => {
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

    it("precio preferente y mayoreo (Fase 27): el mayoreo lleva precio y desde cuántas piezas", async () => {
      const db = asUser(env, "vendedor");
      const tiers = (extra: Record<string, unknown>) =>
        setDoc(doc(db, PRICING), {
          directPriceCents: 9000,
          updatedAt: 3,
          updatedBy: "vendedor",
          ...extra,
        });
      await assertSucceeds(tiers({ wholesalePriceCents: 8000, wholesaleMinQty: 5 }));
      await assertSucceeds(tiers({ wholesalePriceCents: null, wholesaleMinQty: null }));
      await assertFails(tiers({ wholesalePriceCents: 8000, wholesaleMinQty: null }));
      await assertFails(tiers({ wholesalePriceCents: null, wholesaleMinQty: 5 }));
      await assertFails(tiers({ wholesalePriceCents: 8000, wholesaleMinQty: 1 }));
      await assertFails(tiers({ wholesalePriceCents: 80.5, wholesaleMinQty: 5 }));
      await assertFails(
        setDoc(doc(asUser(env, "ops"), PRICING), {
          directPriceCents: null,
          wholesalePriceCents: 8000,
          wholesaleMinQty: 5,
          updatedAt: 3,
          updatedBy: "ops",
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
});
