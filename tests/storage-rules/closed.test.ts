import { assertFails, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { getBytes, ref, uploadBytes } from "firebase/storage";
import { afterAll, beforeAll, describe, it } from "vitest";
import {
  asAnonStorage,
  asUserStorage,
  createStorageRulesTestEnv,
  PNG_BYTES,
  seedObject,
} from "./helpers";

/** Fase 0: `storage.rules` cerrado por completo. Las rutas de §11 se abren en las fases que las
 * usan (catálogo, órdenes de compra, theming), cada una con su prueba. */
describe("Fase 0 · Storage cerrado", () => {
  let env: RulesTestEnvironment;
  const OBJECT = "workspaces/w1/products/p1/foto.png";

  beforeAll(async () => {
    env = await createStorageRulesTestEnv();
    await seedObject(env, OBJECT, PNG_BYTES, "image/png");
  });

  afterAll(async () => {
    await env.cleanup();
  });

  it("un anónimo no puede leer ni subir", async () => {
    const storage = asAnonStorage(env);
    await assertFails(getBytes(ref(storage, OBJECT)));
    await assertFails(uploadBytes(ref(storage, "workspaces/w1/x.png"), PNG_BYTES));
  });

  it("un usuario autenticado no puede leer ni subir", async () => {
    const storage = asUserStorage(env, "u1");
    await assertFails(getBytes(ref(storage, OBJECT)));
    await assertFails(
      uploadBytes(ref(storage, "workspaces/w1/x.png"), PNG_BYTES, { contentType: "image/png" }),
    );
  });
});
