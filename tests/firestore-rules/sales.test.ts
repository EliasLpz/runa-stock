import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { collection, doc, getDoc, getDocs, query, setDoc, where } from "firebase/firestore";
import { afterAll, afterEach, beforeAll, beforeEach, describe, it } from "vitest";
import { asUser, createRulesTestEnv, seedDoc, userDoc, workspaceDoc } from "./helpers";

/** Fase 7 · ventas: cada ubicación ve las suyas; el costo sólo el admin de la principal. */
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

describe("Fase 7 · ventas", () => {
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
    for (const uid of [WID, "ops", "vendedor", "tia", "tiaops", "papas"]) {
      await seedDoc(env, `users/${uid}`, userDoc(uid));
    }
    await seedDoc(env, W, workspaceDoc(WID, { status: "active" }));
    await seedDoc(env, `${W}/members/ops`, member("ops", { main: "operaciones" }));
    await seedDoc(env, `${W}/members/vendedor`, member("vendedor", { main: "ventas" }));
    await seedDoc(env, `${W}/members/tia`, member("tia", { tia: "ventas" }));
    await seedDoc(env, `${W}/members/tiaops`, member("tiaops", { tia: "operaciones" }));
    await seedDoc(env, `${W}/members/papas`, member("papas", { papas: "admin" }));
    await seedDoc(env, `${W}/sales/s1`, { locationId: "tia", folio: "V-0001", createdAt: 1 });
    await seedDoc(env, `${W}/sales/s2`, { locationId: "main", folio: "V-0002", createdAt: 2 });
    await seedDoc(env, `${W}/saleCosts/s1`, { totalCostCents: 100 });
  });

  it("quien vende en un punto ve sólo sus ventas; el admin de la principal todas", async () => {
    const tia = asUser(env, "tia");
    await assertSucceeds(getDoc(doc(tia, `${W}/sales/s1`)));
    await assertFails(getDoc(doc(tia, `${W}/sales/s2`)));
    await assertSucceeds(
      getDocs(query(collection(tia, `${W}/sales`), where("locationId", "==", "tia"))),
    );
    await assertFails(getDoc(doc(asUser(env, "papas"), `${W}/sales/s1`)));
    await assertFails(getDoc(doc(asUser(env, "tiaops"), `${W}/sales/s1`)));
    await assertSucceeds(getDoc(doc(asUser(env, "vendedor"), `${W}/sales/s2`)));
    await assertFails(getDoc(doc(asUser(env, "vendedor"), `${W}/sales/s1`)));
    await assertFails(getDoc(doc(asUser(env, "ops"), `${W}/sales/s2`)));
    await assertSucceeds(getDocs(collection(asUser(env, WID), `${W}/sales`)));
  });

  it("nadie escribe ventas desde el cliente; el costo sólo lo lee el admin", async () => {
    await assertFails(
      setDoc(doc(asUser(env, WID), `${W}/sales/s3`), { locationId: "main", folio: "V-0003" }),
    );
    await assertFails(
      setDoc(doc(asUser(env, "tia"), `${W}/sales/s4`), { locationId: "tia", folio: "V-0004" }),
    );
    await assertSucceeds(getDoc(doc(asUser(env, WID), `${W}/saleCosts/s1`)));
    await assertFails(getDoc(doc(asUser(env, "vendedor"), `${W}/saleCosts/s1`)));
    await assertFails(getDoc(doc(asUser(env, "tia"), `${W}/saleCosts/s1`)));
  });
});
