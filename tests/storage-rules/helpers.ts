import { initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { ref, uploadBytes, type FirebaseStorage } from "firebase/storage";
import { readFileSync } from "node:fs";
import path from "node:path";
import { RULES_TEST_PROJECT_ID } from "../firestore-rules/helpers";

/** Gemelo del helper de `tests/firestore-rules` para `storage.rules` (emulador de Storage, puerto
 * 9199, ver `firebase.json`). */
export async function createStorageRulesTestEnv(): Promise<RulesTestEnvironment> {
  return initializeTestEnvironment({
    projectId: RULES_TEST_PROJECT_ID,
    storage: {
      rules: readFileSync(path.resolve(__dirname, "../../storage.rules"), "utf8"),
      host: "127.0.0.1",
      port: 9199,
    },
  });
}

/** Mismo motivo que el cast de `tests/firestore-rules/helpers.ts`. */
function asModularStorage(compatStorage: unknown): FirebaseStorage {
  return compatStorage as FirebaseStorage;
}

export function asAnonStorage(env: RulesTestEnvironment): FirebaseStorage {
  return asModularStorage(env.unauthenticatedContext().storage());
}

export function asUserStorage(env: RulesTestEnvironment, uid: string): FirebaseStorage {
  return asModularStorage(env.authenticatedContext(uid).storage());
}

/** Siembra un objeto saltándose las reglas, como lo haría el servidor. */
export async function seedObject(
  env: RulesTestEnvironment,
  objectPath: string,
  contents: Uint8Array,
  contentType: string,
): Promise<void> {
  await env.withSecurityRulesDisabled(async (context) => {
    await uploadBytes(ref(asModularStorage(context.storage()), objectPath), contents, {
      contentType,
    });
  });
}

export const PNG_BYTES = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
