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

/** Fase 4 · compras e inventario: lectura por rol, escritura sólo de servidor. */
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

describe("Fase 4 · compras e inventario", () => {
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
    for (const uid of [WID, "primo", "ops", "vendedor", "mama"]) {
      await seedDoc(env, `users/${uid}`, userDoc(uid));
    }
    await seedDoc(env, W, workspaceDoc(WID, { status: "active" }));
    await seedDoc(env, `${W}/members/primo`, member("primo", { main: "admin" }));
    await seedDoc(env, `${W}/members/ops`, member("ops", { main: "operaciones" }));
    await seedDoc(env, `${W}/members/vendedor`, member("vendedor", { main: "ventas" }));
    await seedDoc(env, `${W}/members/mama`, member("mama", { papas: "ventas" }));
    await seedDoc(env, `${W}/purchaseOrders/o1`, { folio: "OC-0001", totalPaidCents: 1 });
    await seedDoc(env, `${W}/purchaseOrderViews/o1`, { folio: "OC-0001" });
    await seedDoc(env, `${W}/stock/p1__good__main`, { locationId: "main", qty: 3 });
    await seedDoc(env, `${W}/stock/p1__good__papas`, { locationId: "papas", qty: 1 });
    await seedDoc(env, `${W}/units/u1`, { locationId: "main", serial: "ABC" });
    await seedDoc(env, `${W}/unitCosts/u1`, { costCents: 450000 });
    await seedDoc(env, `${W}/stockCostLayers/l1`, { totalCostCents: 1 });
    await seedDoc(env, `${W}/stockMovements/m1`, { type: "receive" });
  });

  it("la orden con costos sólo la lee el admin de la principal; operaciones lee el espejo", async () => {
    await assertSucceeds(getDoc(doc(asUser(env, "primo"), `${W}/purchaseOrders/o1`)));
    await assertFails(getDoc(doc(asUser(env, "ops"), `${W}/purchaseOrders/o1`)));
    await assertSucceeds(getDoc(doc(asUser(env, "ops"), `${W}/purchaseOrderViews/o1`)));
    await assertFails(getDoc(doc(asUser(env, "vendedor"), `${W}/purchaseOrderViews/o1`)));
    await assertFails(getDoc(doc(asUser(env, "mama"), `${W}/purchaseOrderViews/o1`)));
  });

  it("nadie escribe compras ni inventario desde el cliente", async () => {
    const db = asUser(env, WID);
    await assertFails(setDoc(doc(db, `${W}/purchaseOrders/o2`), { folio: "x" }));
    await assertFails(
      setDoc(doc(db, `${W}/stock/p1__good__main`), { locationId: "main", qty: 99 }),
    );
    await assertFails(setDoc(doc(db, `${W}/units/u2`), { locationId: "main" }));
    await assertFails(setDoc(doc(db, `${W}/stockMovements/m2`), { type: "receive" }));
    await assertFails(setDoc(doc(db, `${W}/serialIndex/ABC`), { unitId: "u1" }));
    // Folios consecutivos (Fase 16, auditoría): ni el dueño los lee ni los mueve.
    await assertFails(getDoc(doc(db, `${W}/counters/purchaseOrders`)));
    await assertFails(setDoc(doc(db, `${W}/counters/purchaseOrders`), { next: 1 }));
    // Avisos push ya mandados (Ajustes 3): sólo el servidor.
    await assertFails(getDoc(doc(db, `${W}/pushLog/ticket__t1`)));
    await assertFails(setDoc(doc(db, `${W}/pushLog/ticket__t1`), { event: "ticket" }));
    // Correo (fase 2): bitácora y tope diario, sólo el servidor; ni el dueño los lee.
    await assertFails(getDoc(doc(db, `${W}/emailLog/l1`)));
    await assertFails(setDoc(doc(db, `${W}/emailLog/l1`), { status: "sent" }));
    await assertFails(getDoc(doc(db, `${W}/emailUsage/2026-11-30`)));
    await assertFails(setDoc(doc(db, `${W}/emailUsage/2026-11-30`), { count: 0 }));
  });

  it("el stock se lee por ubicación", async () => {
    await assertSucceeds(getDoc(doc(asUser(env, "vendedor"), `${W}/stock/p1__good__main`)));
    await assertFails(getDoc(doc(asUser(env, "mama"), `${W}/stock/p1__good__main`)));
    await assertSucceeds(getDoc(doc(asUser(env, "mama"), `${W}/stock/p1__good__papas`)));
    await assertSucceeds(
      getDocs(
        query(collection(asUser(env, "mama"), `${W}/stock`), where("locationId", "==", "papas")),
      ),
    );
    await assertSucceeds(getDoc(doc(asUser(env, "ops"), `${W}/units/u1`)));
  });

  it("los costos por pieza son sólo del admin de la principal", async () => {
    await assertSucceeds(getDoc(doc(asUser(env, "primo"), `${W}/unitCosts/u1`)));
    await assertFails(getDoc(doc(asUser(env, "ops"), `${W}/unitCosts/u1`)));
    await assertFails(getDoc(doc(asUser(env, "vendedor"), `${W}/stockCostLayers/l1`)));
  });

  it("con stock, el producto ya no cambia de serializado", async () => {
    const product = {
      name: "Laptop",
      barcodes: [],
      images: [],
      serialized: true,
      createdAt: 1,
      createdBy: WID,
      archivedAt: null,
    };
    await seedDoc(env, `${W}/products/p1`, { ...product, hasStock: true });
    const db = asUser(env, "ops");
    await assertFails(updateDoc(doc(db, `${W}/products/p1`), { serialized: false }));
    await assertFails(updateDoc(doc(db, `${W}/products/p1`), { hasStock: false }));
    await assertSucceeds(updateDoc(doc(db, `${W}/products/p1`), { name: "Laptop HP" }));
    await seedDoc(env, `${W}/products/p2`, product);
    await assertSucceeds(updateDoc(doc(db, `${W}/products/p2`), { serialized: false }));
  });
});
