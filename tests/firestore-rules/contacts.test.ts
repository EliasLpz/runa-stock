import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { deleteDoc, doc, getDoc, setDoc, updateDoc } from "firebase/firestore";
import { afterAll, beforeAll, describe, it } from "vitest";
import { asUser, createRulesTestEnv, seedDoc, userDoc, workspaceDoc } from "./helpers";

/**
 * Ajustes 2 · contactos del Directorio: sólo el admin de la principal los ve y los edita; se
 * archivan, no se borran.
 */
const WID = "bodega";
const CONTACT = `workspaces/${WID}/contacts/c1`;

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

const contact = (overrides: Record<string, unknown> = {}) => ({
  name: "Persona Encargada",
  role: "manager",
  phone: "55 1234 5678",
  email: null,
  address: null,
  notes: null,
  createdAt: 1,
  archivedAt: null,
  ...overrides,
});

describe("Ajustes 2 · contactos", () => {
  let env: RulesTestEnvironment;

  beforeAll(async () => {
    env = await createRulesTestEnv();
    for (const uid of [WID, "admin", "vendedor", "punto"]) {
      await seedDoc(env, `users/${uid}`, userDoc(uid));
    }
    await seedDoc(env, `workspaces/${WID}`, workspaceDoc(WID, { status: "active" }));
    await seedDoc(env, `workspaces/${WID}/members/admin`, member("admin", { main: "admin" }));
    await seedDoc(
      env,
      `workspaces/${WID}/members/vendedor`,
      member("vendedor", { main: "ventas" }),
    );
    await seedDoc(env, `workspaces/${WID}/members/punto`, member("punto", { norte: "admin" }));
  });
  afterAll(async () => {
    await env.clearFirestore();
    await env.cleanup();
  });

  it("el admin de la principal crea, edita y archiva; no se borran", async () => {
    const db = asUser(env, "admin");
    await assertSucceeds(setDoc(doc(db, CONTACT), contact()));
    await assertSucceeds(updateDoc(doc(db, CONTACT), { phone: "55 0000 0000", updatedAt: 2 }));
    await assertSucceeds(updateDoc(doc(db, CONTACT), { archivedAt: 3, updatedAt: 3 }));
    await assertFails(updateDoc(doc(db, CONTACT), { role: "jefe" }));
    await assertFails(updateDoc(doc(db, CONTACT), { createdAt: 9 }));
    await assertFails(setDoc(doc(db, `workspaces/${WID}/contacts/c2`), contact({ extra: 1 })));
    await assertFails(deleteDoc(doc(db, CONTACT)));
  });

  it("ni quien vende ni el admin de un punto los ve o los crea", async () => {
    for (const uid of ["vendedor", "punto"]) {
      await assertFails(getDoc(doc(asUser(env, uid), CONTACT)));
      await assertFails(
        setDoc(doc(asUser(env, uid), `workspaces/${WID}/contacts/${uid}`), contact()),
      );
    }
  });
});
