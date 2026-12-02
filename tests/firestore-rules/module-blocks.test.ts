import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import { afterAll, afterEach, beforeAll, beforeEach, describe, it } from "vitest";
import { asUser, createRulesTestEnv, seedDoc, userDoc, workspaceDoc } from "./helpers";

/**
 * Fase 19 · módulos apagados a una cuenta (D-19.3). Se cierran las escrituras de cliente y las
 * lecturas de colecciones de un solo módulo (tickets, solicitudes); las que leen varios módulos
 * (ventas) siguen abiertas. Otra cuenta de la misma bodega no cambia y el super admin lee todo.
 */
const WID = "charly";
const W = `workspaces/${WID}`;

function member(uid: string, access: Record<string, string>) {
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
  };
}

function product(uid: string) {
  return {
    name: "Cable",
    brand: null,
    model: null,
    category: "Cables",
    barcodes: [],
    supplierId: null,
    images: [],
    publicPriceCents: 10000,
    serialized: false,
    notes: null,
    createdAt: 1,
    createdBy: uid,
    updatedAt: null,
    archivedAt: null,
  };
}

function restock(uid: string) {
  return {
    branchId: "tia",
    branchName: "Tía",
    type: "restock",
    lines: [{ productId: "p1", productName: "Cable", condition: "good", qty: 1 }],
    text: null,
    status: "open",
    answer: null,
    answeredByName: null,
    answeredAt: null,
    transferId: null,
    createdBy: uid,
    createdByName: "Tía",
    createdAt: serverTimestamp(),
    updatedAt: null,
  };
}

const block = (uid: string, blockedModules: string[], extra = {}) =>
  userDoc(uid, { blockedModules, ...extra });

describe("Fase 19 · módulos apagados a una cuenta", () => {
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
    for (const uid of [WID, "admin2", "tia", "tia2"]) {
      await seedDoc(env, `users/${uid}`, userDoc(uid));
    }
    await seedDoc(env, "users/elias", userDoc("elias", { roles: ["admin"] }));
    await seedDoc(env, W, workspaceDoc(WID, { status: "active" }));
    await seedDoc(env, `${W}/branches/tia`, {
      name: "Tía",
      contactName: null,
      phone: null,
      status: "active",
      defaultPaymentMode: "consignment",
      createdAt: 1,
      archivedAt: null,
    });
    await seedDoc(env, `${W}/members/admin2`, member("admin2", { main: "admin" }));
    await seedDoc(env, `${W}/members/tia`, member("tia", { tia: "ventas" }));
    await seedDoc(env, `${W}/members/tia2`, member("tia2", { tia: "ventas" }));
    await seedDoc(env, `${W}/products/p1`, product(WID));
    await seedDoc(env, `${W}/tickets/t1`, { locationId: "main", status: "new" });
    await seedDoc(env, `${W}/sales/s1`, { locationId: "main" });
    await seedDoc(env, `${W}/branchRequests/r1`, { ...restock("tia"), createdAt: 1 });
  });

  it("catálogo apagado: no crea ni edita productos; otro admin de la bodega sí", async () => {
    await seedDoc(env, `users/${WID}`, block(WID, ["catalog"]));
    const owner = asUser(env, WID);
    await assertFails(setDoc(doc(owner, `${W}/products/p2`), product(WID)));
    await assertFails(updateDoc(doc(owner, `${W}/products/p1`), { name: "Otro" }));
    // Leer el catálogo sigue abierto: lo usan Ventas, Existencias y la recepción.
    await assertSucceeds(getDoc(doc(owner, `${W}/products/p1`)));
    const other = asUser(env, "admin2");
    await assertSucceeds(setDoc(doc(other, `${W}/products/p3`), product("admin2")));
  });

  it("tickets apagados: ni los lee ni los mueve; el super admin sí los lee", async () => {
    await seedDoc(env, `users/${WID}`, block(WID, ["tickets"]));
    const owner = asUser(env, WID);
    await assertFails(getDoc(doc(owner, `${W}/tickets/t1`)));
    await assertSucceeds(getDoc(doc(asUser(env, "admin2"), `${W}/tickets/t1`)));
    await seedDoc(
      env,
      "users/elias",
      userDoc("elias", { roles: ["admin"], blockedModules: ["tickets"] }),
    );
    await assertSucceeds(getDoc(doc(asUser(env, "elias"), `${W}/tickets/t1`)));
  });

  it("solicitudes apagadas: el punto no pide ni lee; su compañero sí", async () => {
    await seedDoc(env, "users/tia", block("tia", ["requests"]));
    await assertFails(setDoc(doc(asUser(env, "tia"), `${W}/branchRequests/r2`), restock("tia")));
    await assertFails(getDoc(doc(asUser(env, "tia"), `${W}/branchRequests/r1`)));
    await assertSucceeds(
      setDoc(doc(asUser(env, "tia2"), `${W}/branchRequests/r3`), restock("tia2")),
    );
    await assertSucceeds(getDoc(doc(asUser(env, "tia2"), `${W}/branchRequests/r1`)));
  });

  it("ventas apagadas no cierran la lectura de ventas (Reportes las usa, D-19.3)", async () => {
    await seedDoc(env, `users/${WID}`, block(WID, ["sales"]));
    await assertSucceeds(getDoc(doc(asUser(env, WID), `${W}/sales/s1`)));
  });

  it("puntos y documentos PDF apagados: no los edita", async () => {
    await seedDoc(env, `users/${WID}`, block(WID, ["branches", "settings"]));
    const owner = asUser(env, WID);
    await assertFails(updateDoc(doc(owner, `${W}/branches/tia`), { name: "Tía 2", updatedAt: 2 }));
    await assertFails(
      setDoc(doc(owner, `${W}/pdfSettings/main`), { businessName: "X", updatedAt: 1 }),
    );
    await assertSucceeds(
      updateDoc(doc(asUser(env, "admin2"), `${W}/branches/tia`), { name: "Tía 2", updatedAt: 2 }),
    );
  });

  it("proveedores apagados: no da de alta un proveedor", async () => {
    await seedDoc(env, `users/${WID}`, block(WID, ["suppliers"]));
    const supplier = {
      name: "Steren",
      phone: null,
      phoneKey: null,
      email: null,
      address: null,
      location: null,
      notes: null,
      customer: false,
      supplier: true,
      manager: false,
      partner: false,
      supplierType: "vendor",
      contactPerson: null,
      createdAt: 1,
      createdBy: WID,
      updatedAt: null,
      archivedAt: null,
    };
    await assertFails(setDoc(doc(asUser(env, WID), `${W}/people/x1`), supplier));
    await assertSucceeds(
      setDoc(doc(asUser(env, "admin2"), `${W}/people/x2`), { ...supplier, createdBy: "admin2" }),
    );
  });
});
