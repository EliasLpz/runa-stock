import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { afterAll, afterEach, beforeAll, describe, it } from "vitest";
import { asAnon, asUser, createRulesTestEnv, seedDoc } from "./helpers";

/**
 * Fase 0: `firestore.rules` está cerrado por completo hasta la Fase 1. Esta suite es la garantía
 * de que la plantilla de "modo prueba" no vuelve: si alguien abre una ruta sin escribir su
 * prueba, aquí se ve. Las fases siguientes reemplazan este archivo por pruebas por colección.
 */
describe("Fase 0 · Firestore cerrado", () => {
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

  const PATHS = ["users/u1", "workspaces/w1", "workspaces/w1/members/u1", "appConfig/flags"];

  it.each(PATHS)("un anónimo no puede leer ni escribir %s", async (docPath) => {
    await seedDoc(env, docPath, { seeded: true });
    const db = asAnon(env);
    await assertFails(getDoc(doc(db, docPath)));
    await assertFails(setDoc(doc(db, docPath), { hacked: true }));
  });

  it.each(PATHS)("un usuario autenticado no puede leer ni escribir %s", async (docPath) => {
    await seedDoc(env, docPath, { seeded: true });
    const db = asUser(env, "u1");
    await assertFails(getDoc(doc(db, docPath)));
    await assertFails(setDoc(doc(db, docPath), { hacked: true }));
  });

  it("el Admin SDK (reglas deshabilitadas) sí escribe: las rutas /api siguen funcionando", async () => {
    await assertSucceeds(seedDoc(env, "workspaces/w1", { ok: true }));
  });
});
