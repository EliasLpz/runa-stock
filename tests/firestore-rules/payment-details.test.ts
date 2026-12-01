import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { deleteDoc, doc, getDoc, setDoc } from "firebase/firestore";
import { afterAll, beforeAll, describe, it } from "vitest";
import { asUser, createRulesTestEnv, seedDoc, userDoc, workspaceDoc } from "./helpers";

/**
 * Fase 17 · datos de pago por ubicación. Los escribe sólo el servidor (`/api/payment-details`);
 * los lee quien cobra en esa ubicación. En un punto, el dueño sólo ve el "sí/no" (D-17.3).
 */
const WID = "bodega";
const OTHER = "otra";
const NORTE = `workspaces/${WID}/paymentDetails/norte`;
const MAIN = `workspaces/${WID}/paymentDetails/main`;
const NORTE_STATUS = `workspaces/${WID}/paymentStatus/norte`;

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

const details = (overrides: Record<string, unknown> = {}) => ({
  enabled: true,
  holder: "Charly",
  bank: "BBVA",
  clabe: "002010077777777771",
  cardNumber: null,
  payLinkUrl: null,
  instructions: null,
  updatedAt: 1,
  updatedByName: "Charly",
  ...overrides,
});

describe("Fase 17 · datos de pago", () => {
  let env: RulesTestEnvironment;

  beforeAll(async () => {
    env = await createRulesTestEnv();
    for (const uid of [WID, OTHER, "adminmain", "ventasmain", "adminnorte", "ventasnorte", "sur"]) {
      await seedDoc(env, `users/${uid}`, userDoc(uid));
    }
    await seedDoc(env, `workspaces/${WID}`, workspaceDoc(WID, { status: "active" }));
    await seedDoc(env, `workspaces/${OTHER}`, workspaceDoc(OTHER, { status: "active" }));
    await seedDoc(env, `workspaces/${WID}/branches/norte`, { name: "Norte" });
    const members: Array<[string, Record<string, string>]> = [
      ["adminmain", { main: "admin" }],
      ["ventasmain", { main: "ventas" }],
      ["adminnorte", { norte: "admin" }],
      ["ventasnorte", { norte: "ventas" }],
      ["sur", { sur: "admin" }],
    ];
    for (const [uid, access] of members) {
      await seedDoc(env, `workspaces/${WID}/members/${uid}`, member(uid, access));
    }
    await seedDoc(env, NORTE, details());
    await seedDoc(env, MAIN, details({ holder: "Bodega" }));
    await seedDoc(env, NORTE_STATUS, { enabled: true, updatedAt: 1 });
  });
  afterAll(async () => {
    await env.clearFirestore();
    await env.cleanup();
  });

  it("nadie los escribe desde el cliente (los guarda el servidor)", async () => {
    for (const uid of [WID, "adminmain", "adminnorte"]) {
      await assertFails(setDoc(doc(asUser(env, uid), NORTE), details()));
      await assertFails(setDoc(doc(asUser(env, uid), MAIN), details()));
      await assertFails(setDoc(doc(asUser(env, uid), NORTE_STATUS), { enabled: false }));
    }
  });

  it("nadie los borra", async () => {
    await assertFails(deleteDoc(doc(asUser(env, "adminnorte"), NORTE)));
    await assertFails(deleteDoc(doc(asUser(env, WID), MAIN)));
    await assertFails(deleteDoc(doc(asUser(env, WID), NORTE_STATUS)));
  });

  it("los del punto los lee su gente; ni el dueño, ni la principal, ni otro punto", async () => {
    await assertSucceeds(getDoc(doc(asUser(env, "adminnorte"), NORTE)));
    await assertSucceeds(getDoc(doc(asUser(env, "ventasnorte"), NORTE)));
    await assertFails(getDoc(doc(asUser(env, WID), NORTE)));
    await assertFails(getDoc(doc(asUser(env, "adminmain"), NORTE)));
    await assertFails(getDoc(doc(asUser(env, "sur"), NORTE)));
    await assertFails(getDoc(doc(asUser(env, OTHER), NORTE)));
  });

  it("los de la principal los leen el dueño y su gente que cobra", async () => {
    await assertSucceeds(getDoc(doc(asUser(env, WID), MAIN)));
    await assertSucceeds(getDoc(doc(asUser(env, "adminmain"), MAIN)));
    await assertSucceeds(getDoc(doc(asUser(env, "ventasmain"), MAIN)));
    await assertFails(getDoc(doc(asUser(env, "adminnorte"), MAIN)));
    await assertFails(getDoc(doc(asUser(env, OTHER), MAIN)));
  });

  it("el sí/no lo ve quien tiene acceso a la ubicación, el dueño incluido", async () => {
    await assertSucceeds(getDoc(doc(asUser(env, WID), NORTE_STATUS)));
    await assertSucceeds(getDoc(doc(asUser(env, "ventasnorte"), NORTE_STATUS)));
    await assertFails(getDoc(doc(asUser(env, "sur"), NORTE_STATUS)));
    await assertFails(getDoc(doc(asUser(env, OTHER), NORTE_STATUS)));
  });
});
