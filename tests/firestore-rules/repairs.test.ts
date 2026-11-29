import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { collection, doc, getDoc, getDocs, setDoc } from "firebase/firestore";
import { afterAll, afterEach, beforeAll, beforeEach, describe, it } from "vitest";
import { asUser, createRulesTestEnv, seedDoc, userDoc, workspaceDoc } from "./helpers";

/** Fase 5 · inventario global, reparaciones y merma: lectura por rol, escritura sólo servidor. */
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

describe("Fase 5 · inventario global y reparaciones", () => {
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
    for (const uid of [WID, "primo", "ops", "vendedor", "mama", "intruso"]) {
      await seedDoc(env, `users/${uid}`, userDoc(uid));
    }
    await seedDoc(env, W, workspaceDoc(WID, { status: "active" }));
    await seedDoc(env, `${W}/members/primo`, member("primo", { main: "admin" }));
    await seedDoc(env, `${W}/members/ops`, member("ops", { main: "operaciones" }));
    await seedDoc(env, `${W}/members/vendedor`, member("vendedor", { main: "ventas" }));
    await seedDoc(env, `${W}/members/mama`, member("mama", { papas: "ventas" }));
    await seedDoc(env, `${W}/stock/p1__good__papas`, { locationId: "papas", qty: 1 });
    await seedDoc(env, `${W}/stock/p1__in_repair__repair:tecnico`, {
      locationId: "repair:tecnico",
      qty: 1,
    });
    await seedDoc(env, `${W}/units/u1`, { locationId: "repair:tecnico", serial: "ABC" });
    await seedDoc(env, `${W}/repairs/r1`, { folio: "REP-0001", costCents: 80000 });
    await seedDoc(env, `${W}/repairViews/r1`, { folio: "REP-0001", hasCost: true });
    await seedDoc(env, `${W}/movementCosts/m1`, { costCents: 5000 });
  });

  it("la principal ve todo el inventario; un punto sólo lo suyo", async () => {
    for (const uid of ["primo", "ops", "vendedor"]) {
      await assertSucceeds(getDocs(collection(asUser(env, uid), `${W}/stock`)));
      await assertSucceeds(getDoc(doc(asUser(env, uid), `${W}/units/u1`)));
    }
    await assertSucceeds(getDoc(doc(asUser(env, "mama"), `${W}/stock/p1__good__papas`)));
    await assertFails(getDoc(doc(asUser(env, "mama"), `${W}/stock/p1__in_repair__repair:tecnico`)));
    await assertFails(getDoc(doc(asUser(env, "mama"), `${W}/units/u1`)));
    await assertFails(getDocs(collection(asUser(env, "intruso"), `${W}/stock`)));
  });

  it("la reparación con costo es del admin; operaciones ve el espejo; ventas nada", async () => {
    await assertSucceeds(getDoc(doc(asUser(env, "primo"), `${W}/repairs/r1`)));
    await assertFails(getDoc(doc(asUser(env, "ops"), `${W}/repairs/r1`)));
    await assertSucceeds(getDoc(doc(asUser(env, "ops"), `${W}/repairViews/r1`)));
    await assertFails(getDoc(doc(asUser(env, "vendedor"), `${W}/repairViews/r1`)));
    await assertFails(getDoc(doc(asUser(env, "mama"), `${W}/repairViews/r1`)));
  });

  it("el costo de la merma es sólo del admin y nada se escribe desde el cliente", async () => {
    await assertSucceeds(getDoc(doc(asUser(env, "primo"), `${W}/movementCosts/m1`)));
    await assertFails(getDoc(doc(asUser(env, "ops"), `${W}/movementCosts/m1`)));
    await assertFails(getDoc(doc(asUser(env, "vendedor"), `${W}/movementCosts/m1`)));
    const owner = asUser(env, WID);
    await assertFails(setDoc(doc(owner, `${W}/repairs/r2`), { folio: "x" }));
    await assertFails(setDoc(doc(owner, `${W}/repairViews/r2`), { folio: "x" }));
    await assertFails(setDoc(doc(owner, `${W}/movementCosts/m2`), { costCents: 1 }));
  });
});
