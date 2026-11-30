import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  collection,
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
 * Fase 2 · puntos y miembros por ubicación. Escenario de Charly: "Papás" y "Tía" son puntos; la
 * mamá vende en los dos; la tía sólo en el suyo; el primo es admin de la bodega principal.
 */
const WID = "charly";

function member(
  uid: string,
  access: Record<string, string>,
  overrides: Record<string, unknown> = {},
) {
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
    ...overrides,
  };
}

function branch(name: string, overrides: Record<string, unknown> = {}) {
  return {
    name,
    contactName: null,
    phone: null,
    status: "active",
    defaultPaymentMode: "consignment",
    createdAt: 1,
    archivedAt: null,
    ...overrides,
  };
}

describe("Fase 2 · branches, members e invites", () => {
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
    for (const uid of [WID, "mama", "tia", "primo", "extrano"]) {
      await seedDoc(env, `users/${uid}`, userDoc(uid));
    }
    await seedDoc(env, `workspaces/${WID}`, workspaceDoc(WID, { status: "active" }));
    await seedDoc(env, `workspaces/${WID}/branches/papas`, branch("Papás de Charly"));
    await seedDoc(env, `workspaces/${WID}/branches/tia`, branch("Tía Charly"));
    await seedDoc(
      env,
      `workspaces/${WID}/members/mama`,
      member("mama", { papas: "ventas", tia: "ventas" }),
    );
    await seedDoc(env, `workspaces/${WID}/members/tia`, member("tia", { tia: "admin" }));
    await seedDoc(env, `workspaces/${WID}/members/primo`, member("primo", { main: "admin" }));
  });

  describe("aislamiento por ubicación", () => {
    it("la tía lee su punto y no el de los papás; no lista los puntos", async () => {
      const db = asUser(env, "tia");
      await assertSucceeds(getDoc(doc(db, `workspaces/${WID}/branches/tia`)));
      await assertFails(getDoc(doc(db, `workspaces/${WID}/branches/papas`)));
      await assertFails(getDocs(collection(db, `workspaces/${WID}/branches`)));
    });

    it("la mamá, con acceso a los dos, lee los dos", async () => {
      const db = asUser(env, "mama");
      await assertSucceeds(getDoc(doc(db, `workspaces/${WID}/branches/papas`)));
      await assertSucceeds(getDoc(doc(db, `workspaces/${WID}/branches/tia`)));
    });

    it("un punto suspendido corta sólo ese punto", async () => {
      await seedDoc(
        env,
        `workspaces/${WID}/members/mama`,
        member("mama", { papas: "ventas", tia: "ventas" }, { suspendedLocations: ["papas"] }),
      );
      const db = asUser(env, "mama");
      await assertFails(getDoc(doc(db, `workspaces/${WID}/branches/papas`)));
      await assertSucceeds(getDoc(doc(db, `workspaces/${WID}/branches/tia`)));
    });

    it("con la bodega suspendida, el miembro sólo ve la bodega y su propio documento", async () => {
      await seedDoc(
        env,
        `workspaces/${WID}/members/mama`,
        member("mama", { papas: "ventas" }, { workspaceStatus: "suspended" }),
      );
      const db = asUser(env, "mama");
      await assertFails(getDoc(doc(db, `workspaces/${WID}/branches/papas`)));
      await assertSucceeds(getDoc(doc(db, `workspaces/${WID}`)));
      await assertSucceeds(getDoc(doc(db, `workspaces/${WID}/members/mama`)));
    });

    it("alguien sin membresía no ve nada de la bodega", async () => {
      const db = asUser(env, "extrano");
      await assertFails(getDoc(doc(db, `workspaces/${WID}`)));
      await assertFails(getDoc(doc(db, `workspaces/${WID}/branches/tia`)));
      await assertFails(getDoc(doc(db, `workspaces/${WID}/members/mama`)));
    });

    it("una cuenta suspendida pierde su membresía", async () => {
      await seedDoc(env, "users/mama", userDoc("mama", { status: "suspended" }));
      await assertFails(getDoc(doc(asUser(env, "mama"), `workspaces/${WID}/branches/papas`)));
    });
  });

  describe("alta y edición de puntos", () => {
    it("el dueño y el admin de la bodega principal dan de alta un punto activo", async () => {
      await assertSucceeds(
        setDoc(doc(asUser(env, WID), `workspaces/${WID}/branches/nuevo`), branch("Nuevo")),
      );
      await assertSucceeds(
        setDoc(doc(asUser(env, "primo"), `workspaces/${WID}/branches/otro`), branch("Otro")),
      );
    });

    it("el encargado es una ficha del Directorio con su nombre copiado (Ajustes 3)", async () => {
      const db = asUser(env, WID);
      await assertSucceeds(
        setDoc(
          doc(db, `workspaces/${WID}/branches/con-encargado`),
          branch("Con encargado", { managerId: "persona-1", contactName: "Persona Uno" }),
        ),
      );
      await assertSucceeds(
        updateDoc(doc(db, `workspaces/${WID}/branches/con-encargado`), {
          managerId: null,
          contactName: null,
          updatedAt: 2,
        }),
      );
      await assertFails(
        setDoc(doc(db, `workspaces/${WID}/branches/mal`), branch("Mal", { managerId: 7 })),
      );
    });

    it("el margen por defecto del punto es un entero de 0 a 1000 (Fase 6)", async () => {
      const db = asUser(env, WID);
      await assertSucceeds(
        setDoc(
          doc(db, `workspaces/${WID}/branches/margen`),
          branch("Margen", { defaultMarkupPct: 12 }),
        ),
      );
      await assertFails(
        setDoc(
          doc(db, `workspaces/${WID}/branches/caro`),
          branch("Caro", { defaultMarkupPct: 2000 }),
        ),
      );
      await assertFails(
        setDoc(
          doc(db, `workspaces/${WID}/branches/medio`),
          branch("Medio", { defaultMarkupPct: 1.5 }),
        ),
      );
    });

    it("el descuento al punto es un entero de 0 a 100 (Ajustes 4)", async () => {
      const db = asUser(env, WID);
      await assertSucceeds(
        setDoc(
          doc(db, `workspaces/${WID}/branches/descuento`),
          branch("Descuento", { defaultDiscountPct: 12 }),
        ),
      );
      await assertFails(
        setDoc(
          doc(db, `workspaces/${WID}/branches/regalo`),
          branch("Regalo", { defaultDiscountPct: 200 }),
        ),
      );
      await assertFails(
        setDoc(
          doc(db, `workspaces/${WID}/branches/fraccion`),
          branch("Fraccion", { defaultDiscountPct: 1.5 }),
        ),
      );
    });

    it("ni ventas ni el admin de un punto dan de alta puntos", async () => {
      await assertFails(
        setDoc(doc(asUser(env, "mama"), `workspaces/${WID}/branches/x`), branch("X")),
      );
      await assertFails(
        setDoc(doc(asUser(env, "tia"), `workspaces/${WID}/branches/y`), branch("Y")),
      );
    });

    it("el estado no se escribe desde el cliente, ni al crear ni al editar", async () => {
      const db = asUser(env, WID);
      await assertFails(
        setDoc(doc(db, `workspaces/${WID}/branches/z`), branch("Z", { status: "suspended" })),
      );
      await assertFails(
        updateDoc(doc(db, `workspaces/${WID}/branches/papas`), { status: "archived" }),
      );
      await assertSucceeds(
        updateDoc(doc(db, `workspaces/${WID}/branches/papas`), {
          phone: "5512345678",
          updatedAt: 2,
        }),
      );
    });

    it("con la bodega en revisión el dueño todavía no crea puntos", async () => {
      await seedDoc(env, `workspaces/${WID}`, workspaceDoc(WID, { status: "pending" }));
      await assertFails(
        setDoc(doc(asUser(env, WID), `workspaces/${WID}/branches/nuevo`), branch("Nuevo")),
      );
    });
  });

  describe("members e invites", () => {
    it("cada quien lee su membresía; el admin de un punto no lee las ajenas", async () => {
      await assertSucceeds(getDoc(doc(asUser(env, "tia"), `workspaces/${WID}/members/tia`)));
      await assertFails(getDoc(doc(asUser(env, "tia"), `workspaces/${WID}/members/mama`)));
      await assertFails(getDocs(collection(asUser(env, "tia"), `workspaces/${WID}/members`)));
    });

    it("dueño y admin de la bodega principal listan el equipo, pero nadie lo escribe", async () => {
      await assertSucceeds(getDocs(collection(asUser(env, WID), `workspaces/${WID}/members`)));
      await assertSucceeds(getDocs(collection(asUser(env, "primo"), `workspaces/${WID}/members`)));
      await assertFails(
        setDoc(
          doc(asUser(env, WID), `workspaces/${WID}/members/nuevo`),
          member("nuevo", { main: "ventas" }),
        ),
      );
      await assertFails(
        updateDoc(doc(asUser(env, "mama"), `workspaces/${WID}/members/mama`), {
          access: { main: "admin" },
        }),
      );
    });

    it("las invitaciones las lee el admin de la bodega y nadie las escribe", async () => {
      const invite = {
        workspaceId: WID,
        email: "nuevo@test.mx",
        access: { tia: "ventas" },
        locationIds: ["tia"],
        invitedBy: "tia",
        invitedAt: 1,
        expiresAt: 2,
      };
      await seedDoc(env, `invites/${WID}__nuevo@test.mx`, invite);
      const byWorkspace = (uid: string) =>
        getDocs(query(collection(asUser(env, uid), "invites"), where("workspaceId", "==", WID)));
      await assertSucceeds(byWorkspace(WID));
      await assertSucceeds(getDoc(doc(asUser(env, "tia"), `invites/${WID}__nuevo@test.mx`)));
      await assertFails(byWorkspace("mama"));
      await assertFails(getDoc(doc(asUser(env, "extrano"), `invites/${WID}__nuevo@test.mx`)));
      await assertFails(setDoc(doc(asUser(env, WID), "invites/otra"), invite));
    });
  });
});
