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

/** Lo que `storage.rules` no abre sigue cerrado. Las rutas de §11 se abren en las fases que las
 * usan (productos en la 3, órdenes de compra en la 4, theming en la 13), cada una con su prueba. */
describe("Storage cerrado fuera de las rutas abiertas", () => {
  let env: RulesTestEnvironment;
  const OBJECT = "workspaces/w1/branding/logo.png";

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
