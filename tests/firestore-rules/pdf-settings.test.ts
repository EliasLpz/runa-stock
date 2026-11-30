import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { deleteDoc, doc, getDoc, setDoc, updateDoc } from "firebase/firestore";
import { afterAll, beforeAll, describe, it } from "vitest";
import { asUser, createRulesTestEnv, seedDoc, userDoc, workspaceDoc } from "./helpers";

/**
 * Ajustes 2 · documentos PDF: los lee toda la gente activa de la bodega (quien vende descarga la
 * nota); los escribe el admin de la principal; las condiciones se archivan, no se borran.
 */
const WID = "bodega";
const SETTINGS = `workspaces/${WID}/pdfSettings/main`;
const CONDITION = `workspaces/${WID}/pdfConditions/c1`;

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

const settings = (overrides: Record<string, unknown> = {}) => ({
  businessName: "Mi negocio",
  phone: "55 1234 5678",
  email: "ventas@ejemplo.com",
  address: null,
  website: null,
  taxId: null,
  watermarkEnabled: true,
  watermarkText: "Mi negocio",
  footer: null,
  validDays: 15,
  showLogo: true,
  updatedAt: 1,
  ...overrides,
});

const condition = (overrides: Record<string, unknown> = {}) => ({
  title: "Pago",
  body: "50% de anticipo",
  category: "payment",
  defaultOn: true,
  createdAt: 1,
  archivedAt: null,
  ...overrides,
});

describe("Ajustes 2 · documentos PDF", () => {
  let env: RulesTestEnvironment;

  beforeAll(async () => {
    env = await createRulesTestEnv();
    for (const uid of [WID, "admin", "vendedor", "punto", "extrano"]) {
      await seedDoc(env, `users/${uid}`, userDoc(uid));
    }
    await seedDoc(env, `workspaces/${WID}`, workspaceDoc(WID, { status: "active" }));
    await seedDoc(env, `workspaces/${WID}/members/admin`, member("admin", { main: "admin" }));
    await seedDoc(
      env,
      `workspaces/${WID}/members/vendedor`,
      member("vendedor", { main: "ventas" }),
    );
    await seedDoc(env, `workspaces/${WID}/members/punto`, member("punto", { norte: "ventas" }));
  });
  afterAll(async () => {
    await env.clearFirestore();
    await env.cleanup();
  });

  it("el admin de la principal configura; nadie más", async () => {
    await assertSucceeds(setDoc(doc(asUser(env, "admin"), SETTINGS), settings()));
    await assertFails(setDoc(doc(asUser(env, "vendedor"), SETTINGS), settings()));
    await assertFails(
      setDoc(doc(asUser(env, "admin"), `workspaces/${WID}/pdfSettings/otro`), settings()),
    );
    await assertFails(setDoc(doc(asUser(env, "admin"), SETTINGS), settings({ validDays: 0 })));
    await assertFails(setDoc(doc(asUser(env, "admin"), SETTINGS), settings({ logo: "x" })));
  });

  it("1.1.6 · contacto de un punto: sólo su admin, ni el dueño ni la principal", async () => {
    await seedDoc(env, `workspaces/${WID}/branches/norte`, { name: "Norte", archivedAt: null });
    await seedDoc(
      env,
      `workspaces/${WID}/members/adminnorte`,
      member("adminnorte", { norte: "admin" }),
    );
    await seedDoc(env, `users/adminnorte`, userDoc("adminnorte"));
    await seedDoc(
      env,
      `workspaces/${WID}/members/ambos`,
      member("ambos", { main: "admin", norte: "admin" }),
    );
    await seedDoc(env, `users/ambos`, userDoc("ambos"));
    const CONTACT = `workspaces/${WID}/pdfSettings/norte`;
    const contact = (overrides: Record<string, unknown> = {}) => ({
      businessName: null,
      phone: "771 000 0000",
      email: "norte@ejemplo.com",
      address: "Av. Norte 1",
      updatedAt: 1,
      updatedByName: "Ana",
      ...overrides,
    });

    await assertSucceeds(setDoc(doc(asUser(env, "adminnorte"), CONTACT), contact()));
    // Quien es admin de la principal y también de ese punto, por su acceso al punto.
    await assertSucceeds(setDoc(doc(asUser(env, "ambos"), CONTACT), contact()));
    await assertFails(setDoc(doc(asUser(env, WID), CONTACT), contact()));
    await assertFails(setDoc(doc(asUser(env, "admin"), CONTACT), contact()));
    await assertFails(setDoc(doc(asUser(env, "punto"), CONTACT), contact()));
    // Sólo los campos de contacto, y un punto que exista.
    await assertFails(setDoc(doc(asUser(env, "adminnorte"), CONTACT), contact({ taxId: "X" })));
    await assertFails(
      setDoc(doc(asUser(env, "adminnorte"), `workspaces/${WID}/pdfSettings/sur`), contact()),
    );
    await assertFails(setDoc(doc(asUser(env, "adminnorte"), SETTINGS), settings()));
    // Lo lee toda la bodega (la nota de venta del punto lo usa).
    await assertSucceeds(getDoc(doc(asUser(env, "punto"), CONTACT)));
    await assertSucceeds(getDoc(doc(asUser(env, WID), CONTACT)));
    await assertFails(getDoc(doc(asUser(env, "extrano"), CONTACT)));
  });

  it("Ajustes 8 · la tasa de IVA incluido va de 0 a 100", async () => {
    const db = asUser(env, "admin");
    await assertSucceeds(setDoc(doc(db, SETTINGS), settings({ taxPct: 16 })));
    await assertSucceeds(setDoc(doc(db, SETTINGS), settings({ taxPct: 0 })));
    await assertSucceeds(setDoc(doc(db, SETTINGS), settings({ taxPct: 8.5 })));
    await assertFails(setDoc(doc(db, SETTINGS), settings({ taxPct: 101 })));
    await assertFails(setDoc(doc(db, SETTINGS), settings({ taxPct: -1 })));
    await assertFails(setDoc(doc(db, SETTINGS), settings({ taxPct: "16" })));
  });

  it("quien vende, también en un punto, lo lee; alguien de fuera no", async () => {
    await assertSucceeds(getDoc(doc(asUser(env, "punto"), SETTINGS)));
    await assertFails(getDoc(doc(asUser(env, "extrano"), SETTINGS)));
  });

  it("condiciones: el admin las crea, edita y archiva; no se borran", async () => {
    const db = asUser(env, "admin");
    await assertSucceeds(setDoc(doc(db, CONDITION), condition()));
    await assertSucceeds(updateDoc(doc(db, CONDITION), { archivedAt: 5, updatedAt: 5 }));
    await assertFails(updateDoc(doc(db, CONDITION), { title: "" }));
    await assertFails(updateDoc(doc(db, CONDITION), { category: "colores" }));
    await assertFails(deleteDoc(doc(db, CONDITION)));
    await assertFails(
      setDoc(doc(asUser(env, "vendedor"), `workspaces/${WID}/pdfConditions/c2`), condition()),
    );
    await assertSucceeds(getDoc(doc(asUser(env, "vendedor"), CONDITION)));
  });
});
