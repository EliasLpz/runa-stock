import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { afterAll, afterEach, beforeAll, beforeEach, describe, it } from "vitest";
import { asUser, createRulesTestEnv, seedDoc, userDoc, workspaceDoc } from "./helpers";

/**
 * Ajustes 3 · Directorio con una sola ficha por persona. "admin" es admin de la principal, "ops"
 * es operaciones en la principal, "vendedor" es ventas en la principal, "norte" vende en el punto
 * "norte" y "bodeguero" es operaciones en el punto "sur".
 */
const WID = "bodega";
const people = `workspaces/${WID}/people`;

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

const NO_ROLES = {
  customer: false,
  customerLocationIds: [],
  supplier: false,
  supplierType: null,
  contactPerson: null,
  manager: false,
  partner: false,
};

function person(createdBy: string, overrides: Record<string, unknown> = {}) {
  return {
    ...NO_ROLES,
    name: "Persona de prueba",
    phone: "5512345678",
    email: null,
    address: null,
    notes: null,
    createdAt: 1,
    createdBy,
    archivedAt: null,
    ...overrides,
  };
}
const customer = (uid: string, loc: string, extra: Record<string, unknown> = {}) =>
  person(uid, { customer: true, customerLocationIds: [loc], ...extra });
const links = `workspaces/${WID}/customerLinks`;
function link(loc: string, personId: string, extra: Record<string, unknown> = {}) {
  return {
    personId,
    locationId: loc,
    name: "Persona de prueba",
    phone: "5512345678",
    email: null,
    address: null,
    location: null,
    notes: null,
    discountPct: null,
    discountReason: null,
    createdAt: 1,
    createdBy: "admin",
    archivedAt: null,
    ...extra,
  };
}
const supplier = (uid: string, extra: Record<string, unknown> = {}) =>
  person(uid, { supplier: true, supplierType: "vendor", ...extra });

describe("Ajustes 3 · directorio (people)", () => {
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
  beforeEach(async () => {
    for (const uid of [WID, "admin", "ops", "vendedor", "norte", "bodeguero", "extrano"]) {
      await seedDoc(env, `users/${uid}`, userDoc(uid));
    }
    await seedDoc(env, `workspaces/${WID}`, workspaceDoc(WID, { status: "active" }));
    await seedDoc(env, `workspaces/${WID}/members/admin`, member("admin", { main: "admin" }));
    await seedDoc(env, `workspaces/${WID}/members/ops`, member("ops", { main: "operaciones" }));
    await seedDoc(
      env,
      `workspaces/${WID}/members/vendedor`,
      member("vendedor", { main: "ventas" }),
    );
    await seedDoc(env, `workspaces/${WID}/members/norte`, member("norte", { norte: "ventas" }));
    await seedDoc(
      env,
      `workspaces/${WID}/members/bodeguero`,
      member("bodeguero", { sur: "operaciones" }),
    );
  });

  it("el admin de la principal crea una ficha con varios papeles, la lista toda y la archiva", async () => {
    const db = asUser(env, "admin");
    await assertSucceeds(
      setDoc(
        doc(db, `${people}/p1`),
        customer("admin", "norte", { supplier: true, supplierType: "repair", manager: true }),
      ),
    );
    await assertSucceeds(setDoc(doc(db, `${people}/p2`), person("admin")));
    await assertSucceeds(getDocs(collection(db, people)));
    await assertSucceeds(updateDoc(doc(db, `${people}/p1`), { archivedAt: 5, updatedAt: 5 }));
    await assertFails(deleteDoc(doc(db, `${people}/p1`)));
  });

  it("forma de la ficha: cliente con ubicación, proveedor con tipo, sin campos extra", async () => {
    const db = asUser(env, "admin");
    await assertFails(setDoc(doc(db, `${people}/x1`), person("admin", { customer: true })));
    await assertFails(setDoc(doc(db, `${people}/x2`), person("admin", { supplier: true })));
    await assertFails(setDoc(doc(db, `${people}/x3`), supplier("admin", { supplierType: "otro" })));
    await assertFails(setDoc(doc(db, `${people}/x4`), person("admin", { rfc: "XAXX010101000" })));
    await assertFails(
      setDoc(doc(db, `${people}/x5`), person("admin", { address: "x".repeat(201) })),
    );
    await assertFails(
      setDoc(doc(db, `${people}/x6`), customer("admin", "main", { discountPct: 120 })),
    );
    await assertFails(
      setDoc(doc(db, `${people}/x7`), customer("admin", "main", { discountPct: 12.5 })),
    );
    await assertFails(setDoc(doc(db, `${people}/x8`), person("otro")));
    // Punto en el mapa (Ajustes 3): coordenadas válidas, etiqueta y nada más.
    await assertFails(
      setDoc(
        doc(db, `${people}/x9`),
        person("admin", { location: { lat: 120, lon: 0, label: "x" } }),
      ),
    );
    await assertFails(
      setDoc(
        doc(db, `${people}/x10`),
        person("admin", { location: { lat: 19.4, lon: -99.1, label: "x", zoom: 3 } }),
      ),
    );
    await assertSucceeds(
      setDoc(
        doc(db, `${people}/mapa`),
        person("admin", { location: { lat: 19.4326, lon: -99.1332, label: "Centro, CDMX" } }),
      ),
    );
    await assertSucceeds(
      setDoc(
        doc(db, `${people}/ok`),
        customer("admin", "main", { discountPct: 10, discountReason: "Cliente frecuente" }),
      ),
    );
  });

  describe("clientes (séptima tanda)", () => {
    it("la ficha guarda dónde compra; las de antes con una sola ubicación siguen valiendo", async () => {
      const db = asUser(env, "admin");
      await assertSucceeds(
        setDoc(
          doc(db, `${people}/varios`),
          person("admin", {
            customer: true,
            customerLocationIds: ["main", "norte"],
            phoneKey: "5512345678",
          }),
        ),
      );
      await assertFails(
        setDoc(
          doc(db, `${people}/vacio`),
          person("admin", { customer: true, customerLocationIds: [] }),
        ),
      );
      const legacy: Record<string, unknown> = person("admin", {
        customer: true,
        customerLocationId: "norte",
      });
      delete legacy.customerLocationIds;
      await seedDoc(env, `${people}/vieja`, legacy);
      await assertSucceeds(updateDoc(doc(db, `${people}/vieja`), { archivedAt: 5, updatedAt: 5 }));
    });

    it("un punto no ve el Directorio ni da de alta fichas: el alta va por el servidor", async () => {
      await seedDoc(env, `${people}/c1`, customer("admin", "norte"));
      const db = asUser(env, "norte");
      await assertFails(getDoc(doc(db, `${people}/c1`)));
      await assertFails(setDoc(doc(db, `${people}/c2`), customer("norte", "norte")));
      await assertFails(updateDoc(doc(db, `${people}/c1`), { phone: "5500000000" }));
      await assertFails(getDocs(query(collection(db, people), where("customer", "==", true))));
    });

    it("cada ubicación lista sólo sus vínculos; el admin de la principal, todos", async () => {
      await seedDoc(env, `${links}/norte__c1`, link("norte", "c1"));
      await seedDoc(env, `${links}/main__c1`, link("main", "c1"));
      const mine = (uid: string, loc: string) =>
        getDocs(query(collection(asUser(env, uid), links), where("locationId", "==", loc)));
      await assertSucceeds(mine("norte", "norte"));
      await assertFails(mine("norte", "main"));
      await assertFails(getDocs(collection(asUser(env, "norte"), links)));
      await assertSucceeds(mine("vendedor", "main"));
      await assertFails(mine("bodeguero", "sur"));
      await assertSucceeds(getDocs(collection(asUser(env, "admin"), links)));
      await assertFails(getDoc(doc(asUser(env, "extrano"), `${links}/norte__c1`)));
    });

    it("quien vende edita sus datos y lo archiva, pero no el nombre ni a quién apunta", async () => {
      await seedDoc(env, `${links}/norte__c1`, link("norte", "c1"));
      const ref = doc(asUser(env, "norte"), `${links}/norte__c1`);
      await assertSucceeds(
        updateDoc(ref, {
          phone: "5599999999",
          discountPct: 5,
          discountReason: "Vecina",
          updatedAt: 2,
        }),
      );
      await assertSucceeds(updateDoc(ref, { archivedAt: 3, updatedAt: 3 }));
      await assertFails(updateDoc(ref, { name: "Otro nombre" }));
      await assertFails(updateDoc(ref, { locationId: "main" }));
      await assertFails(updateDoc(ref, { personId: "c2" }));
      await assertFails(updateDoc(ref, { discountPct: 120 }));
      // Cliente preferente (Fase 27): un sí o no.
      await assertSucceeds(updateDoc(ref, { preferred: true, updatedAt: 4 }));
      await assertFails(updateDoc(ref, { preferred: "sí" }));
      await assertFails(
        updateDoc(doc(asUser(env, "bodeguero"), `${links}/norte__c1`), { phone: "1" }),
      );
    });

    it("sólo el admin de la principal crea vínculos (desde el Directorio) y cambia el nombre", async () => {
      await assertFails(
        setDoc(
          doc(asUser(env, "norte"), `${links}/norte__c9`),
          link("norte", "c9", { createdBy: "norte" }),
        ),
      );
      const db = asUser(env, "admin");
      await assertSucceeds(setDoc(doc(db, `${links}/norte__c9`), link("norte", "c9")));
      await assertFails(setDoc(doc(db, `${links}/sur__c8`), link("norte", "c8")));
      await assertFails(setDoc(doc(db, `${links}/norte__c7`), link("norte", "c7", { rfc: "X" })));
      await assertSucceeds(updateDoc(doc(db, `${links}/norte__c9`), { name: "Nombre corregido" }));
      await assertFails(deleteDoc(doc(db, `${links}/norte__c9`)));
    });
  });

  describe("proveedores", () => {
    it("la principal los lista; un punto no", async () => {
      await seedDoc(env, `${people}/s1`, supplier("admin"));
      const onlySuppliers = (uid: string) =>
        getDocs(query(collection(asUser(env, uid), people), where("supplier", "==", true)));
      await assertSucceeds(onlySuppliers("vendedor"));
      await assertSucceeds(getDoc(doc(asUser(env, "ops"), `${people}/s1`)));
      await assertFails(onlySuppliers("norte"));
      await assertFails(getDocs(collection(asUser(env, "vendedor"), people)));
    });

    it("admin y operaciones de la principal los dan de alta; ventas no", async () => {
      await assertSucceeds(setDoc(doc(asUser(env, "ops"), `${people}/s2`), supplier("ops")));
      await assertFails(setDoc(doc(asUser(env, "vendedor"), `${people}/s3`), supplier("vendedor")));
      await assertFails(
        setDoc(
          doc(asUser(env, "ops"), `${people}/s4`),
          supplier("ops", { customer: true, customerLocationIds: ["main"] }),
        ),
      );
    });

    it("operaciones edita los datos de proveedor, no los de cliente", async () => {
      await seedDoc(
        env,
        `${people}/s1`,
        supplier("admin", { customer: true, customerLocationIds: ["main"] }),
      );
      const ref = doc(asUser(env, "ops"), `${people}/s1`);
      await assertSucceeds(updateDoc(ref, { contactPerson: "Mostrador", supplierType: "repair" }));
      await assertFails(updateDoc(ref, { discountPct: 30 }));
      await assertFails(updateDoc(ref, { archivedAt: 3 }));
    });
  });

  it("alguien de fuera no lee nada", async () => {
    await seedDoc(env, `${people}/s1`, supplier("admin"));
    await assertFails(getDoc(doc(asUser(env, "extrano"), `${people}/s1`)));
  });
});
