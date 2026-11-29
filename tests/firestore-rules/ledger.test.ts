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
  orderBy,
  query,
  setDoc,
  where,
} from "firebase/firestore";
import { afterAll, afterEach, beforeAll, beforeEach, describe, it } from "vitest";
import { asUser, createRulesTestEnv, seedDoc, userDoc, workspaceDoc } from "./helpers";

/** Fase 9 · cuenta corriente: admin y ventas de la principal, y el admin del punto dueño. */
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

describe("Fase 9 · cuenta corriente", () => {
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
    for (const uid of [WID, "ops", "vendedor", "tiaadmin", "tiaventas", "papas"]) {
      await seedDoc(env, `users/${uid}`, userDoc(uid));
    }
    await seedDoc(env, W, workspaceDoc(WID, { status: "active" }));
    await seedDoc(env, `${W}/members/ops`, member("ops", { main: "operaciones" }));
    await seedDoc(env, `${W}/members/vendedor`, member("vendedor", { main: "ventas" }));
    await seedDoc(env, `${W}/members/tiaadmin`, member("tiaadmin", { tia: "admin" }));
    await seedDoc(env, `${W}/members/tiaventas`, member("tiaventas", { tia: "ventas" }));
    await seedDoc(env, `${W}/members/papas`, member("papas", { papas: "admin" }));
    await seedDoc(env, `${W}/branchLedger/l1`, { branchId: "tia", amountCents: 100, at: 1 });
    await seedDoc(env, `${W}/branchLedger/l2`, { branchId: "papas", amountCents: 200, at: 2 });
    await seedDoc(env, `${W}/branchBalances/tia`, { branchId: "tia", balanceCents: 100 });
  });

  it("la principal (admin y ventas) ve todas las cuentas; operaciones no", async () => {
    await assertSucceeds(getDocs(collection(asUser(env, WID), `${W}/branchLedger`)));
    await assertSucceeds(getDocs(collection(asUser(env, "vendedor"), `${W}/branchLedger`)));
    await assertSucceeds(getDocs(collection(asUser(env, "vendedor"), `${W}/branchBalances`)));
    await assertFails(getDoc(doc(asUser(env, "ops"), `${W}/branchLedger/l1`)));
    await assertFails(getDoc(doc(asUser(env, "ops"), `${W}/branchBalances/tia`)));
  });

  it("el admin del punto ve sólo su cuenta; su gente de ventas no", async () => {
    const tia = asUser(env, "tiaadmin");
    await assertSucceeds(
      getDocs(
        query(
          collection(tia, `${W}/branchLedger`),
          where("branchId", "==", "tia"),
          orderBy("at", "desc"),
        ),
      ),
    );
    await assertSucceeds(getDoc(doc(tia, `${W}/branchBalances/tia`)));
    await assertFails(getDoc(doc(tia, `${W}/branchLedger/l2`)));
    await assertFails(getDocs(collection(tia, `${W}/branchLedger`)));
    await assertFails(getDoc(doc(asUser(env, "tiaventas"), `${W}/branchLedger/l1`)));
    await assertFails(getDoc(doc(asUser(env, "papas"), `${W}/branchBalances/tia`)));
  });

  it("nadie escribe la cuenta desde el cliente", async () => {
    await assertFails(
      setDoc(doc(asUser(env, WID), `${W}/branchLedger/l3`), { branchId: "tia", amountCents: 1 }),
    );
    await assertFails(
      setDoc(doc(asUser(env, WID), `${W}/branchBalances/tia`), { balanceCents: 0 }),
    );
  });
});
