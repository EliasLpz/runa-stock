import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { doc, setDoc, type Firestore } from "firebase/firestore";
import { getBytes, ref, uploadBytes, type FirebaseStorage } from "firebase/storage";
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, it } from "vitest";
import { RULES_TEST_PROJECT_ID, userDoc, workspaceDoc } from "../firestore-rules/helpers";
import { PNG_BYTES } from "./helpers";

/**
 * Fase 3 · fotos de producto (D-3.5). `storage.rules` consulta Firestore para decidir, así que el
 * entorno levanta los dos emuladores.
 */
const WID = "charly";
const FOLDER = `workspaces/${WID}/products/p1`;

function member(access: Record<string, string>) {
  return {
    status: "active",
    access,
    locationIds: Object.keys(access),
    workspaceStatus: "active",
    suspendedLocations: [],
  };
}

describe("Fases 3, 4 y 13 · Storage de productos, órdenes de compra y logo", () => {
  let env: RulesTestEnvironment;

  function storageAs(uid: string): FirebaseStorage {
    return env.authenticatedContext(uid).storage() as unknown as FirebaseStorage;
  }

  beforeAll(async () => {
    env = await initializeTestEnvironment({
      projectId: RULES_TEST_PROJECT_ID,
      firestore: {
        rules: readFileSync(path.resolve(__dirname, "../../firestore.rules"), "utf8"),
        host: "127.0.0.1",
        port: 8080,
      },
      storage: {
        rules: readFileSync(path.resolve(__dirname, "../../storage.rules"), "utf8"),
        host: "127.0.0.1",
        port: 9199,
      },
    });
    await env.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore() as unknown as Firestore;
      for (const uid of [WID, "ops", "mama", "extrano"]) {
        await setDoc(doc(db, `users/${uid}`), userDoc(uid));
      }
      await setDoc(doc(db, `workspaces/${WID}`), workspaceDoc(WID, { status: "active" }));
      await setDoc(doc(db, `workspaces/${WID}/members/ops`), member({ main: "operaciones" }));
      await setDoc(doc(db, `workspaces/${WID}/members/mama`), member({ papas: "ventas" }));
      const storage = context.storage() as unknown as FirebaseStorage;
      await uploadBytes(ref(storage, `${FOLDER}/seed.png`), PNG_BYTES, {
        contentType: "image/png",
      });
    });
  });

  afterAll(async () => {
    await env.clearFirestore();
    await env.cleanup();
  });

  it("el dueño y operaciones de la principal suben fotos", async () => {
    await assertSucceeds(
      uploadBytes(ref(storageAs(WID), `${FOLDER}/a.png`), PNG_BYTES, { contentType: "image/png" }),
    );
    await assertSucceeds(
      uploadBytes(ref(storageAs("ops"), `${FOLDER}/b.webp`), PNG_BYTES, {
        contentType: "image/webp",
      }),
    );
  });

  it("un vendedor de punto ve las fotos pero no sube", async () => {
    await assertSucceeds(getBytes(ref(storageAs("mama"), `${FOLDER}/seed.png`)));
    await assertFails(
      uploadBytes(ref(storageAs("mama"), `${FOLDER}/c.png`), PNG_BYTES, {
        contentType: "image/png",
      }),
    );
  });

  it("alguien de fuera no ve ni sube", async () => {
    await assertFails(getBytes(ref(storageAs("extrano"), `${FOLDER}/seed.png`)));
    await assertFails(
      uploadBytes(ref(storageAs("extrano"), `${FOLDER}/d.png`), PNG_BYTES, {
        contentType: "image/png",
      }),
    );
  });

  it("fotos de la orden de compra: sube el admin, operaciones sólo ve", async () => {
    const order = `workspaces/${WID}/purchaseOrders/o1`;
    await assertSucceeds(
      uploadBytes(ref(storageAs(WID), `${order}/caja.png`), PNG_BYTES, {
        contentType: "image/png",
      }),
    );
    await assertSucceeds(getBytes(ref(storageAs("ops"), `${order}/caja.png`)));
    await assertFails(
      uploadBytes(ref(storageAs("ops"), `${order}/otra.png`), PNG_BYTES, {
        contentType: "image/png",
      }),
    );
    await assertFails(getBytes(ref(storageAs("mama"), `${order}/caja.png`)));
  });

  it("logo de la bodega (Fase 13): sube el admin de la principal, la bodega lo ve", async () => {
    const branding = `workspaces/${WID}/branding`;
    await assertSucceeds(
      uploadBytes(ref(storageAs(WID), `${branding}/logo.png`), PNG_BYTES, {
        contentType: "image/png",
      }),
    );
    await assertSucceeds(getBytes(ref(storageAs("mama"), `${branding}/logo.png`)));
    await assertFails(
      uploadBytes(ref(storageAs("ops"), `${branding}/otro.png`), PNG_BYTES, {
        contentType: "image/png",
      }),
    );
    await assertFails(getBytes(ref(storageAs("extrano"), `${branding}/logo.png`)));
    await assertFails(
      uploadBytes(ref(storageAs(WID), `${branding}/logo.pdf`), PNG_BYTES, {
        contentType: "application/pdf",
      }),
    );
  });

  it("sólo imágenes de hasta 2 MB", async () => {
    await assertFails(
      uploadBytes(ref(storageAs(WID), `${FOLDER}/doc.pdf`), PNG_BYTES, {
        contentType: "application/pdf",
      }),
    );
    await assertFails(
      uploadBytes(
        ref(storageAs(WID), `${FOLDER}/grande.png`),
        new Uint8Array(2 * 1024 * 1024 + 1),
        {
          contentType: "image/png",
        },
      ),
    );
  });
});
