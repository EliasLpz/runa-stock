import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { collection, doc, getDoc, getDocs, setDoc, updateDoc } from "firebase/firestore";
import { afterAll, afterEach, beforeAll, describe, it } from "vitest";
import { asAnon, asUser, createRulesTestEnv, seedDoc, userDoc } from "./helpers";

/**
 * Fase 1 · identidad: `users/{uid}` y `usernames/{slug}`. Lo central: un cliente no puede darse
 * roles ni cambiar su estado, y una cuenta suspendida sólo ve su propio perfil.
 */
describe("Fase 1 · users y usernames", () => {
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

  async function reserve(uid: string, slug = uid) {
    await seedDoc(env, `usernames/${slug}`, { username: slug, ownerId: uid, createdAt: 1 });
  }

  describe("alta de usernames", () => {
    it("una cuenta sin perfil reserva un slug a su nombre", async () => {
      const db = asUser(env, "charly");
      await assertSucceeds(
        setDoc(doc(db, "usernames/charly"), {
          username: "charly",
          ownerId: "charly",
          createdAt: 1,
        }),
      );
    });

    it("no reserva a nombre de otro, ni un slug reservado, ni con formato inválido", async () => {
      const db = asUser(env, "charly");
      await assertFails(
        setDoc(doc(db, "usernames/hector"), {
          username: "hector",
          ownerId: "hector",
          createdAt: 1,
        }),
      );
      await assertFails(
        setDoc(doc(db, "usernames/admin"), { username: "admin", ownerId: "charly", createdAt: 1 }),
      );
      await assertFails(
        setDoc(doc(db, "usernames/Charly"), {
          username: "Charly",
          ownerId: "charly",
          createdAt: 1,
        }),
      );
    });

    it("una cuenta con perfil ya no acapara más slugs", async () => {
      await reserve("charly");
      await seedDoc(env, "users/charly", userDoc("charly"));
      const db = asUser(env, "charly");
      await assertFails(
        setDoc(doc(db, "usernames/charly-2"), {
          username: "charly-2",
          ownerId: "charly",
          createdAt: 1,
        }),
      );
    });

    it("nadie reescribe ni borra una reserva; se lee por id pero no se lista", async () => {
      await reserve("charly");
      const db = asUser(env, "hector");
      await assertFails(updateDoc(doc(db, "usernames/charly"), { ownerId: "hector" }));
      await assertSucceeds(getDoc(doc(asAnon(env), "usernames/charly")));
      await assertFails(getDocs(collection(asAnon(env), "usernames")));
    });
  });

  describe("alta de users", () => {
    it("crea su perfil sin roles y activo, con el username que reservó", async () => {
      await reserve("charly");
      const db = asUser(env, "charly", { email: "charly@test.mx" });
      await assertSucceeds(
        setDoc(doc(db, "users/charly"), userDoc("charly", { email: "charly@test.mx" })),
      );
    });

    it("rechaza un alta que se dé el rol de admin o un estado distinto", async () => {
      await reserve("charly");
      const db = asUser(env, "charly");
      await assertFails(setDoc(doc(db, "users/charly"), userDoc("charly", { roles: ["admin"] })));
      await assertFails(
        setDoc(doc(db, "users/charly"), userDoc("charly", { status: "suspended" })),
      );
    });

    it("rechaza un username que no reservó o un correo distinto al del token", async () => {
      await reserve("hector");
      const db = asUser(env, "charly", { email: "charly@test.mx" });
      await assertFails(setDoc(doc(db, "users/charly"), userDoc("charly", { username: "hector" })));
      await reserve("charly");
      await assertFails(
        setDoc(doc(db, "users/charly"), userDoc("charly", { email: "otro@test.mx" })),
      );
    });

    it("no crea el perfil de otra cuenta", async () => {
      await reserve("hector");
      await assertFails(setDoc(doc(asUser(env, "charly"), "users/hector"), userDoc("hector")));
    });
  });

  describe("lectura y edición de users", () => {
    it("cada quien lee su perfil y no el ajeno; no se lista", async () => {
      await seedDoc(env, "users/charly", userDoc("charly"));
      await seedDoc(env, "users/hector", userDoc("hector"));
      const db = asUser(env, "charly");
      await assertSucceeds(getDoc(doc(db, "users/charly")));
      await assertFails(getDoc(doc(db, "users/hector")));
      await assertFails(getDocs(collection(db, "users")));
    });

    it("acepta términos y cambia su nombre, pero no toca roles, estado ni username", async () => {
      await seedDoc(env, "users/charly", userDoc("charly"));
      const db = asUser(env, "charly");
      await assertSucceeds(
        updateDoc(doc(db, "users/charly"), {
          legalAcceptedAt: 123,
          legalAcceptedVersion: "2026-12-01.1",
          displayName: "Charly",
        }),
      );
      await assertFails(updateDoc(doc(db, "users/charly"), { roles: ["admin"] }));
      // Los dispositivos para avisos push los guarda /api/push/tokens (Ajustes 3).
      await assertFails(updateDoc(doc(db, "users/charly"), { pushTokens: ["token"] }));
      await assertFails(updateDoc(doc(db, "users/charly"), { status: "active", username: "x" }));
      await assertFails(
        updateDoc(doc(db, "users/charly"), { memberships: [{ workspaceId: "w" }] }),
      );
    });

    it("Fase 19: nadie se devuelve sus módulos apagados desde el cliente", async () => {
      await seedDoc(
        env,
        "users/charly",
        userDoc("charly", { blockedModules: ["sales"], blockedModulesNote: "Mantenimiento" }),
      );
      await seedDoc(env, "users/elias", userDoc("elias", { roles: ["admin"] }));
      const db = asUser(env, "charly");
      await assertFails(updateDoc(doc(db, "users/charly"), { blockedModules: [] }));
      await assertFails(updateDoc(doc(db, "users/charly"), { blockedModulesNote: null }));
      // Tampoco el super admin desde el cliente: lo escribe /api/admin/users/{uid}/modules.
      await assertFails(
        updateDoc(doc(asUser(env, "elias"), "users/charly"), { blockedModules: [] }),
      );
    });

    it("una cuenta suspendida lee su perfil (para ver el aviso) pero no lo edita", async () => {
      await seedDoc(env, "users/charly", userDoc("charly", { status: "suspended" }));
      const db = asUser(env, "charly");
      await assertSucceeds(getDoc(doc(db, "users/charly")));
      await assertFails(updateDoc(doc(db, "users/charly"), { legalAcceptedAt: 1 }));
    });

    it("el super admin lee y lista todas las cuentas, pero no las escribe desde el cliente", async () => {
      await seedDoc(env, "users/elias", userDoc("elias", { roles: ["admin"] }));
      await seedDoc(env, "users/charly", userDoc("charly"));
      const db = asUser(env, "elias");
      await assertSucceeds(getDoc(doc(db, "users/charly")));
      await assertSucceeds(getDocs(collection(db, "users")));
      await assertFails(updateDoc(doc(db, "users/charly"), { status: "suspended" }));
    });

    it("un super admin suspendido pierde el acceso de admin", async () => {
      await seedDoc(
        env,
        "users/elias",
        userDoc("elias", { roles: ["admin"], status: "suspended" }),
      );
      await seedDoc(env, "users/charly", userDoc("charly"));
      await assertFails(getDoc(doc(asUser(env, "elias"), "users/charly")));
    });
  });
});
