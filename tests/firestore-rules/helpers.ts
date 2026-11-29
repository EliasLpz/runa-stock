import { initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, setDoc, type Firestore } from "firebase/firestore";
import { readFileSync } from "node:fs";
import path from "node:path";

/** `demo-` fuerza al emulador a tratarlo como proyecto local puro: sin tocar nunca el proyecto
 * real de `.firebaserc` (`runa-stock`), sin credenciales. Debe coincidir exactamente con el
 * `--project` de `npm run test:rules` (`package.json`): `firebase.json` tiene
 * `singleProjectMode: true`, así que un ID distinto no crea un proyecto aislado. */
export const RULES_TEST_PROJECT_ID = "demo-runa-stock";

export async function createRulesTestEnv(): Promise<RulesTestEnvironment> {
  return initializeTestEnvironment({
    projectId: RULES_TEST_PROJECT_ID,
    firestore: {
      rules: readFileSync(path.resolve(__dirname, "../../firestore.rules"), "utf8"),
      host: "127.0.0.1",
      port: 8080,
    },
  });
}

/** `RulesTestContext.firestore()` está tipado contra el SDK "compat" aunque en runtime devuelve
 * una instancia modular real: el cast sólo alinea el tipo declarado con el real. */
function asModularFirestore(compatFirestore: unknown): Firestore {
  return compatFirestore as Firestore;
}

/** Sesión de cliente autenticada como `uid`, sujeta a las reglas reales. */
export function asUser(env: RulesTestEnvironment, uid: string): Firestore {
  return asModularFirestore(env.authenticatedContext(uid).firestore());
}

/** Sesión sin autenticar: tienda pública, visitante. */
export function asAnon(env: RulesTestEnvironment): Firestore {
  return asModularFirestore(env.unauthenticatedContext().firestore());
}

/** Siembra datos saltándose las reglas, como lo haría el servidor real vía `firebase-admin`.
 * Nunca usar esto para las aserciones en sí. */
export async function seedDoc(
  env: RulesTestEnvironment,
  docPath: string,
  data: Record<string, unknown>,
): Promise<void> {
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(asModularFirestore(context.firestore()), docPath), data);
  });
}
