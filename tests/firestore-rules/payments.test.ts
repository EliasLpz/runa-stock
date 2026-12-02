import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { deleteDoc, doc, getDoc, setDoc } from "firebase/firestore";
import { afterAll, beforeAll, describe, it } from "vitest";
import { asAnon, asUser, createRulesTestEnv, seedDoc, userDoc, workspaceDoc } from "./helpers";

/**
 * Fase 18 · cobro en línea. La cuenta conectada la ve sólo el admin de esa ubicación (D-P3); los
 * secretos, los estados de OAuth, los intentos y la bitácora del webhook son sólo del servidor.
 */
const WID = "bodega";
const OTHER = "otra";
const ACCOUNT_NORTE = `workspaces/${WID}/paymentAccounts/norte`;
const ACCOUNT_MAIN = `workspaces/${WID}/paymentAccounts/main`;
const EVENT = `workspaces/${WID}/paymentEvents/mercadopago_123_approved_0`;
const SECRET = `paymentSecrets/${WID}__norte`;
const STATE = "oauthStates/nonce123";
const INTENT = `paymentIntents/${WID}__intent1`;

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

const account = {
  provider: "mercadopago",
  externalUserId: "123",
  externalLabel: "norte@test.mx",
  status: "active",
  liveMode: false,
  tokenExpiresAt: 1,
  connectedBy: "adminnorte",
  connectedByName: "Admin Norte",
  connectedAt: 1,
  updatedAt: 1,
  disconnectedAt: null,
};

describe("Fase 18 · cobro en línea", () => {
  let env: RulesTestEnvironment;

  beforeAll(async () => {
    env = await createRulesTestEnv();
    for (const uid of [
      WID,
      OTHER,
      "elias",
      "adminmain",
      "ventasmain",
      "adminnorte",
      "ventasnorte",
    ]) {
      await seedDoc(env, `users/${uid}`, userDoc(uid, uid === "elias" ? { roles: ["admin"] } : {}));
    }
    await seedDoc(env, `workspaces/${WID}`, workspaceDoc(WID, { status: "active" }));
    await seedDoc(env, `workspaces/${OTHER}`, workspaceDoc(OTHER, { status: "active" }));
    await seedDoc(env, `workspaces/${WID}/branches/norte`, { name: "Norte" });
    const members: Array<[string, Record<string, string>]> = [
      ["adminmain", { main: "admin" }],
      ["ventasmain", { main: "ventas" }],
      ["adminnorte", { norte: "admin" }],
      ["ventasnorte", { norte: "ventas" }],
    ];
    for (const [uid, access] of members) {
      await seedDoc(env, `workspaces/${WID}/members/${uid}`, member(uid, access));
    }
    await seedDoc(env, ACCOUNT_NORTE, account);
    await seedDoc(env, ACCOUNT_MAIN, { ...account, connectedBy: WID });
    await seedDoc(env, EVENT, { outcome: "applied" });
    await seedDoc(env, SECRET, { accessTokenEnc: "x", refreshTokenEnc: "y", keyVersion: 1 });
    await seedDoc(env, STATE, { wid: WID, locationId: "norte", codeVerifier: "v" });
    await seedDoc(env, INTENT, { workspaceId: WID, amountCents: 100, status: "open" });
  });
  afterAll(async () => {
    await env.clearFirestore();
    await env.cleanup();
  });

  it("la cuenta de un punto la ve sólo su admin; ni ventas, ni el dueño, ni la principal", async () => {
    await assertSucceeds(getDoc(doc(asUser(env, "adminnorte"), ACCOUNT_NORTE)));
    await assertFails(getDoc(doc(asUser(env, "ventasnorte"), ACCOUNT_NORTE)));
    await assertFails(getDoc(doc(asUser(env, WID), ACCOUNT_NORTE)));
    await assertFails(getDoc(doc(asUser(env, "adminmain"), ACCOUNT_NORTE)));
    await assertFails(getDoc(doc(asUser(env, OTHER), ACCOUNT_NORTE)));
  });

  it("la de la principal la ven el dueño y su admin, no ventas", async () => {
    await assertSucceeds(getDoc(doc(asUser(env, WID), ACCOUNT_MAIN)));
    await assertSucceeds(getDoc(doc(asUser(env, "adminmain"), ACCOUNT_MAIN)));
    await assertFails(getDoc(doc(asUser(env, "ventasmain"), ACCOUNT_MAIN)));
    await assertFails(getDoc(doc(asUser(env, "adminnorte"), ACCOUNT_MAIN)));
  });

  it("nadie escribe ni borra la cuenta desde el cliente", async () => {
    for (const uid of [WID, "adminnorte", "elias"]) {
      await assertFails(setDoc(doc(asUser(env, uid), ACCOUNT_NORTE), account));
      await assertFails(deleteDoc(doc(asUser(env, uid), ACCOUNT_NORTE)));
    }
  });

  it("secretos, estados de OAuth, intentos y bitácora: nadie, ni el super admin", async () => {
    for (const path of [SECRET, STATE, INTENT, EVENT]) {
      for (const db of [asUser(env, WID), asUser(env, "adminnorte"), asUser(env, "elias")]) {
        await assertFails(getDoc(doc(db, path)));
        await assertFails(setDoc(doc(db, path), { hack: true }));
      }
      await assertFails(getDoc(doc(asAnon(env), path)));
    }
  });
});
