import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { collection, doc, getDoc, getDocs, query, setDoc, where } from "firebase/firestore";
import { afterAll, afterEach, beforeAll, beforeEach, describe, it } from "vitest";
import { asUser, createRulesTestEnv, seedDoc, userDoc, workspaceDoc } from "./helpers";

/** Fase 6 · asignaciones: cada punto ve las suyas; la cuenta corriente sigue cerrada. */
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

describe("Fase 6 · asignaciones a puntos", () => {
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
    for (const uid of [WID, "ops", "vendedor", "tia", "papas"]) {
      await seedDoc(env, `users/${uid}`, userDoc(uid));
    }
    await seedDoc(env, W, workspaceDoc(WID, { status: "active" }));
    await seedDoc(env, `${W}/members/ops`, member("ops", { main: "operaciones" }));
    await seedDoc(env, `${W}/members/vendedor`, member("vendedor", { main: "ventas" }));
    await seedDoc(env, `${W}/members/tia`, member("tia", { tia: "ventas" }));
    await seedDoc(env, `${W}/members/papas`, member("papas", { papas: "admin" }));
    await seedDoc(env, `${W}/transfers/t1`, { toLocationId: "tia", folio: "AS-0001" });
    await seedDoc(env, `${W}/transfers/t2`, { toLocationId: "papas", folio: "AS-0002" });
    await seedDoc(env, `${W}/branchPrices/tia__cable`, { priceCents: 28000 });
    await seedDoc(env, `${W}/branchLedger/l1`, { branchId: "tia", amountCents: 1 });
  });

  it("un punto ve sólo sus asignaciones; la principal las ve todas", async () => {
    const tia = asUser(env, "tia");
    await assertSucceeds(getDoc(doc(tia, `${W}/transfers/t1`)));
    await assertFails(getDoc(doc(tia, `${W}/transfers/t2`)));
    await assertSucceeds(
      getDocs(query(collection(tia, `${W}/transfers`), where("toLocationId", "==", "tia"))),
    );
    await assertFails(getDocs(collection(tia, `${W}/transfers`)));
    await assertSucceeds(getDocs(collection(asUser(env, "ops"), `${W}/transfers`)));
  });

  it("el último precio a punto lo ve quien asigna; nadie escribe desde el cliente", async () => {
    await assertSucceeds(getDoc(doc(asUser(env, "vendedor"), `${W}/branchPrices/tia__cable`)));
    await assertFails(getDoc(doc(asUser(env, "ops"), `${W}/branchPrices/tia__cable`)));
    await assertFails(getDoc(doc(asUser(env, "tia"), `${W}/branchPrices/tia__cable`)));
    const owner = asUser(env, WID);
    await assertFails(setDoc(doc(owner, `${W}/transfers/t3`), { toLocationId: "tia" }));
    await assertFails(setDoc(doc(owner, `${W}/branchPrices/x`), { priceCents: 1 }));
  });

  it("la cuenta de un punto no la ve otro punto (Fase 9 la abre al dueño)", async () => {
    await assertSucceeds(getDoc(doc(asUser(env, WID), `${W}/branchLedger/l1`)));
    await assertFails(getDoc(doc(asUser(env, "papas"), `${W}/branchLedger/l1`)));
  });
});
