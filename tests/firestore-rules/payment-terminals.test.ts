import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { deleteDoc, doc, getDoc, setDoc } from "firebase/firestore";
import { afterAll, beforeAll, describe, it } from "vitest";
import { asUser, createRulesTestEnv, seedDoc, userDoc, workspaceDoc } from "./helpers";

/**
 * Fase 21 · terminal Point Smart por ubicación (D-21.2): `paymentTerminals/{locationId}` la lee
 * quien tiene acceso a esa ubicación (para enseñar "Cobrar con terminal") y sólo la escribe el
 * servidor (`/api/payments/terminals`).
 */
const WID = "bodega";
const OTHER = "otra";
const NORTE = `workspaces/${WID}/paymentTerminals/norte`;
const MAIN = `workspaces/${WID}/paymentTerminals/main`;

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

const terminal = {
  provider: "mercadopago",
  terminalId: "NEWLAND_N950__N950NCB801293324",
  label: "Point Smart · …3324",
  operatingMode: "PDV",
  storeId: "1",
  posId: "2",
  linkedAt: 1,
  linkedByName: "Charly",
};

describe("Fase 21 · terminal Point Smart", () => {
  let env: RulesTestEnvironment;

  beforeAll(async () => {
    env = await createRulesTestEnv();
    for (const uid of [WID, OTHER, "ventasmain", "adminnorte", "ventasnorte", "sur"]) {
      await seedDoc(env, `users/${uid}`, userDoc(uid));
    }
    await seedDoc(env, `workspaces/${WID}`, workspaceDoc(WID, { status: "active" }));
    await seedDoc(env, `workspaces/${OTHER}`, workspaceDoc(OTHER, { status: "active" }));
    await seedDoc(env, `workspaces/${WID}/branches/norte`, { name: "Norte" });
    const members: Array<[string, Record<string, string>]> = [
      ["ventasmain", { main: "ventas" }],
      ["adminnorte", { norte: "admin" }],
      ["ventasnorte", { norte: "ventas" }],
      ["sur", { sur: "admin" }],
    ];
    for (const [uid, access] of members) {
      await seedDoc(env, `workspaces/${WID}/members/${uid}`, member(uid, access));
    }
    await seedDoc(env, NORTE, terminal);
    await seedDoc(env, MAIN, terminal);
  });
  afterAll(async () => {
    await env.clearFirestore();
    await env.cleanup();
  });

  it("la lee la gente de esa ubicación (ventas incluida), nadie más", async () => {
    await assertSucceeds(getDoc(doc(asUser(env, "ventasnorte"), NORTE)));
    await assertSucceeds(getDoc(doc(asUser(env, "adminnorte"), NORTE)));
    await assertSucceeds(getDoc(doc(asUser(env, "ventasmain"), MAIN)));
    await assertSucceeds(getDoc(doc(asUser(env, WID), MAIN)));
    await assertFails(getDoc(doc(asUser(env, "sur"), NORTE)));
    await assertFails(getDoc(doc(asUser(env, "ventasnorte"), MAIN)));
    await assertFails(getDoc(doc(asUser(env, OTHER), MAIN)));
  });

  it("nadie la escribe ni la borra desde el cliente", async () => {
    for (const uid of [WID, "adminnorte"]) {
      await assertFails(setDoc(doc(asUser(env, uid), NORTE), terminal));
      await assertFails(setDoc(doc(asUser(env, uid), MAIN), terminal));
    }
    await assertFails(deleteDoc(doc(asUser(env, "adminnorte"), NORTE)));
    await assertFails(deleteDoc(doc(asUser(env, WID), MAIN)));
  });
});
