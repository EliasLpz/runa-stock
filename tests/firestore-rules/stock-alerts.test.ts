import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { afterAll, beforeAll, describe, it } from "vitest";
import { asUser, createRulesTestEnv, seedDoc, userDoc, workspaceDoc } from "./helpers";

/**
 * Fase 24 · existencia baja: `stockAlertSettings/{locationId}` (mínimos) lo lee la gente de esa
 * ubicación y lo escribe el servidor; `lowStockAlerts` (pendientes del correo) es sólo del servidor.
 */
const WID = "bodega";
const NORTE = `workspaces/${WID}/stockAlertSettings/norte`;
const MAIN = `workspaces/${WID}/stockAlertSettings/main`;
const ALERT = `lowStockAlerts/${WID}__norte__cargador`;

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

describe("Fase 24 · mínimos y alertas de existencia", () => {
  let env: RulesTestEnvironment;

  beforeAll(async () => {
    env = await createRulesTestEnv();
    for (const uid of [WID, "opsnorte", "sur"]) {
      await seedDoc(env, `users/${uid}`, userDoc(uid));
    }
    await seedDoc(env, `workspaces/${WID}`, workspaceDoc(WID, { status: "active" }));
    await seedDoc(env, `workspaces/${WID}/branches/norte`, { name: "Norte" });
    await seedDoc(
      env,
      `workspaces/${WID}/members/opsnorte`,
      member("opsnorte", { norte: "operaciones" }),
    );
    await seedDoc(env, `workspaces/${WID}/members/sur`, member("sur", { sur: "admin" }));
    await seedDoc(env, NORTE, { minimums: { cargador: 10 } });
    await seedDoc(env, MAIN, { minimums: {} });
    await seedDoc(env, ALERT, { workspaceId: WID, locationId: "norte", emailedAt: null });
  });
  afterAll(async () => {
    await env.clearFirestore();
    await env.cleanup();
  });

  it("los mínimos los lee la gente de esa ubicación, nadie los escribe", async () => {
    await assertSucceeds(getDoc(doc(asUser(env, "opsnorte"), NORTE)));
    await assertSucceeds(getDoc(doc(asUser(env, WID), MAIN)));
    await assertFails(getDoc(doc(asUser(env, "sur"), NORTE)));
    await assertFails(getDoc(doc(asUser(env, "opsnorte"), MAIN)));
    await assertFails(setDoc(doc(asUser(env, WID), MAIN), { minimums: { x: 1 } }));
    await assertFails(setDoc(doc(asUser(env, "opsnorte"), NORTE), { minimums: {} }));
  });

  it("las alertas pendientes son sólo del servidor", async () => {
    await assertFails(getDoc(doc(asUser(env, WID), ALERT)));
    await assertFails(setDoc(doc(asUser(env, WID), ALERT), { emailedAt: 1 }));
  });
});
