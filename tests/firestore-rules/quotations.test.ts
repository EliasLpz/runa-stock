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

/** Fase 8 · cotizaciones: cada ubicación ve las suyas; nadie las escribe desde el cliente. */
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

describe("Fase 8 · cotizaciones", () => {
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
    for (const uid of [WID, "ops", "vendedor", "tia", "tiaops"]) {
      await seedDoc(env, `users/${uid}`, userDoc(uid));
    }
    await seedDoc(env, W, workspaceDoc(WID, { status: "active" }));
    await seedDoc(env, `${W}/members/ops`, member("ops", { main: "operaciones" }));
    await seedDoc(env, `${W}/members/vendedor`, member("vendedor", { main: "ventas" }));
    await seedDoc(env, `${W}/members/tia`, member("tia", { tia: "ventas" }));
    await seedDoc(env, `${W}/members/tiaops`, member("tiaops", { tia: "operaciones" }));
    await seedDoc(env, `${W}/quotations/q1`, {
      locationId: "tia",
      folio: "C-0001",
      status: "draft",
      createdAt: 1,
    });
    await seedDoc(env, `${W}/quotations/q2`, {
      locationId: "main",
      folio: "C-0002",
      status: "approved",
      createdAt: 2,
    });
  });

  it("quien cotiza en un punto ve sólo las suyas; el admin de la principal todas", async () => {
    const tia = asUser(env, "tia");
    await assertSucceeds(getDoc(doc(tia, `${W}/quotations/q1`)));
    await assertFails(getDoc(doc(tia, `${W}/quotations/q2`)));
    await assertSucceeds(
      getDocs(query(collection(tia, `${W}/quotations`), where("locationId", "==", "tia"))),
    );
    await assertFails(getDoc(doc(asUser(env, "tiaops"), `${W}/quotations/q1`)));
    await assertSucceeds(getDoc(doc(asUser(env, "vendedor"), `${W}/quotations/q2`)));
    await assertFails(getDoc(doc(asUser(env, "vendedor"), `${W}/quotations/q1`)));
    await assertFails(getDoc(doc(asUser(env, "ops"), `${W}/quotations/q2`)));
    await assertSucceeds(getDocs(collection(asUser(env, WID), `${W}/quotations`)));
  });

  it("nadie escribe una cotización desde el cliente, ni borrador ni aprobada", async () => {
    await assertFails(
      setDoc(doc(asUser(env, "tia"), `${W}/quotations/q3`), {
        locationId: "tia",
        status: "draft",
      }),
    );
    await assertFails(updateDoc(doc(asUser(env, "tia"), `${W}/quotations/q1`), { notes: "x" }));
    await assertFails(updateDoc(doc(asUser(env, WID), `${W}/quotations/q2`), { status: "draft" }));
  });
});
