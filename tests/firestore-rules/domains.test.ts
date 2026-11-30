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
import { afterAll, beforeAll, describe, it } from "vitest";
import { asAnon, asUser, createRulesTestEnv, seedDoc, userDoc, workspaceDoc } from "./helpers";

/** Fase 14 · `domains/{hostname}`: lo escribe sólo el super admin, con forma validada; no se
 * borra. Desde Ajustes 2 la bodega lee sus dominios activos (para copiar el enlace de su tienda). */
describe("Fase 14 · dominios propios", () => {
  let env: RulesTestEnvironment;

  const domain = (overrides: Record<string, unknown> = {}) => ({
    hostname: "cdr.com",
    workspaceId: "dueno",
    status: "pending",
    checklist: { appHosting: false, authDomain: false, recaptcha: false },
    note: null,
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  });

  beforeAll(async () => {
    env = await createRulesTestEnv();
    await seedDoc(env, "users/elias", userDoc("elias", { roles: ["admin"] }));
    await seedDoc(env, "users/dueno", userDoc("dueno"));
    await seedDoc(env, "users/otro", userDoc("otro"));
    await seedDoc(env, "workspaces/dueno", workspaceDoc("dueno", { status: "active" }));
  });
  afterAll(async () => {
    await env.clearFirestore();
    await env.cleanup();
  });

  it("el super admin da de alta, enciende y apaga; no borra", async () => {
    const db = asUser(env, "elias");
    await assertSucceeds(setDoc(doc(db, "domains/cdr.com"), domain()));
    await assertSucceeds(
      updateDoc(doc(db, "domains/cdr.com"), {
        status: "active",
        checklist: { appHosting: true, authDomain: true, recaptcha: true },
        updatedAt: 2,
      }),
    );
    await assertSucceeds(getDoc(doc(db, "domains/cdr.com")));
    await assertFails(deleteDoc(doc(db, "domains/cdr.com")));
  });

  it("valida la forma: hostname del id, bodega existente, estado conocido, sin mover de bodega", async () => {
    const db = asUser(env, "elias");
    await assertFails(setDoc(doc(db, "domains/otro.com"), domain()));
    await assertFails(
      setDoc(doc(db, "domains/x.com"), domain({ hostname: "x.com", workspaceId: "nadie" })),
    );
    await assertFails(
      setDoc(doc(db, "domains/y.com"), domain({ hostname: "y.com", status: "live" })),
    );
    await assertFails(setDoc(doc(db, "domains/z.com"), domain({ hostname: "z.com", extra: true })));
    await assertFails(updateDoc(doc(db, "domains/cdr.com"), { workspaceId: "elias" }));
  });

  it("la bodega lee sus dominios activos y nada más; nadie más escribe", async () => {
    const owner = asUser(env, "dueno");
    await assertSucceeds(getDoc(doc(owner, "domains/cdr.com")));
    await assertSucceeds(
      getDocs(
        query(
          collection(owner, "domains"),
          where("workspaceId", "==", "dueno"),
          where("status", "==", "active"),
        ),
      ),
    );
    // Uno que sigue configurándose no se enseña: todavía no sirve.
    await assertSucceeds(
      setDoc(doc(asUser(env, "elias"), "domains/nuevo.com"), domain({ hostname: "nuevo.com" })),
    );
    await assertFails(getDoc(doc(owner, "domains/nuevo.com")));
    await assertFails(getDocs(collection(owner, "domains")));
    await assertFails(setDoc(doc(owner, "domains/w.com"), domain({ hostname: "w.com" })));
    await assertFails(getDoc(doc(asUser(env, "otro"), "domains/cdr.com")));
    await assertFails(getDoc(doc(asAnon(env), "domains/cdr.com")));
  });
});
