import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { deleteDoc, doc, getDoc, setDoc } from "firebase/firestore";
import { afterAll, beforeAll, describe, it } from "vitest";
import { asUser, createRulesTestEnv, seedDoc, userDoc, workspaceDoc } from "./helpers";

/**
 * Fase 20 · WhatsApp pulido. Los textos por ubicación los lee su gente y los guarda el servidor
 * (D-20.4); los enlaces públicos a documentos (`sharedDocs`) quedan cerrados a cliente (D-20.2).
 */
const WID = "bodega";
const OTHER = "otra";
const NORTE = `workspaces/${WID}/messageSettings/norte`;
const MAIN = `workspaces/${WID}/messageSettings/main`;
const SHARED = "sharedDocs/tokenAleatorio";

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

const texts = { sale: "Hola {nombre}", updatedAt: 1, updatedByName: "Charly" };

describe("Fase 20 · mensajes y enlaces públicos", () => {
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
    await seedDoc(env, NORTE, texts);
    await seedDoc(env, MAIN, texts);
    await seedDoc(env, SHARED, { workspaceId: WID, kind: "sale", docId: "v1", locationId: "main" });
  });
  afterAll(async () => {
    await env.clearFirestore();
    await env.cleanup();
  });

  it("los textos los lee la gente de esa ubicación (el dueño incluido)", async () => {
    await assertSucceeds(getDoc(doc(asUser(env, "ventasnorte"), NORTE)));
    await assertSucceeds(getDoc(doc(asUser(env, WID), NORTE)));
    await assertSucceeds(getDoc(doc(asUser(env, "ventasmain"), MAIN)));
    await assertFails(getDoc(doc(asUser(env, "sur"), NORTE)));
    await assertFails(getDoc(doc(asUser(env, "adminnorte"), MAIN)));
    await assertFails(getDoc(doc(asUser(env, OTHER), MAIN)));
  });

  it("nadie escribe ni borra los textos desde el cliente", async () => {
    for (const uid of [WID, "adminnorte"]) {
      await assertFails(setDoc(doc(asUser(env, uid), NORTE), texts));
      await assertFails(setDoc(doc(asUser(env, uid), MAIN), texts));
    }
    await assertFails(deleteDoc(doc(asUser(env, "adminnorte"), NORTE)));
  });

  it("los enlaces públicos no se leen ni se escriben desde el cliente", async () => {
    await assertFails(getDoc(doc(asUser(env, WID), SHARED)));
    await assertFails(setDoc(doc(asUser(env, WID), "sharedDocs/otro"), { workspaceId: WID }));
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), SHARED)));
  });
});
