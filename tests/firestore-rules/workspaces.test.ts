import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { collection, doc, getDoc, getDocs, setDoc, updateDoc } from "firebase/firestore";
import { afterAll, afterEach, beforeAll, describe, it } from "vitest";
import { asAnon, asUser, createRulesTestEnv, seedDoc, userDoc, workspaceDoc } from "./helpers";

/**
 * Fase 1 · bodegas. D-9: nace `pending` mientras el flag lo exija. D-1.3: estado y sellos sólo
 * los escribe el servidor; una bodega `pending`/`suspended` no deja operar nada (sus
 * subcolecciones siguen cerradas) y una cuenta suspendida no lee ni su propia bodega.
 */
describe("Fase 1 · workspaces y appConfig", () => {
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

  describe("alta de la bodega propia", () => {
    it("nace pending si no hay banderas (default de D-9)", async () => {
      await seedDoc(env, "users/charly", userDoc("charly"));
      const db = asUser(env, "charly");
      await assertFails(
        setDoc(doc(db, "workspaces/charly"), workspaceDoc("charly", { status: "active" })),
      );
      await assertSucceeds(setDoc(doc(db, "workspaces/charly"), workspaceDoc("charly")));
    });

    it("con requireWorkspaceApproval apagado nace active, y pending ya no vale", async () => {
      await seedDoc(env, "appConfig/featureFlags", { requireWorkspaceApproval: false });
      await seedDoc(env, "users/charly", userDoc("charly"));
      const db = asUser(env, "charly");
      await assertFails(setDoc(doc(db, "workspaces/charly"), workspaceDoc("charly")));
      await assertSucceeds(
        setDoc(doc(db, "workspaces/charly"), workspaceDoc("charly", { status: "active" })),
      );
    });

    it("no crea una bodega ajena, ni con sellos de aprobación, ni con otro username", async () => {
      await seedDoc(env, "users/charly", userDoc("charly"));
      const db = asUser(env, "charly");
      await assertFails(setDoc(doc(db, "workspaces/hector"), workspaceDoc("hector")));
      await assertFails(
        setDoc(
          doc(db, "workspaces/charly"),
          workspaceDoc("charly", { approvedAt: 1, approvedBy: "charly" }),
        ),
      );
      await assertFails(
        setDoc(doc(db, "workspaces/charly"), workspaceDoc("charly", { username: "hector" })),
      );
    });

    it("una cuenta suspendida o sin perfil no crea bodega", async () => {
      await seedDoc(env, "users/charly", userDoc("charly", { status: "suspended" }));
      await assertFails(
        setDoc(doc(asUser(env, "charly"), "workspaces/charly"), workspaceDoc("charly")),
      );
      await assertFails(
        setDoc(doc(asUser(env, "hector"), "workspaces/hector"), workspaceDoc("hector")),
      );
    });
  });

  describe("lectura y edición", () => {
    it("el dueño lee su bodega pending (para la pantalla de revisión) pero no la edita", async () => {
      await seedDoc(env, "users/charly", userDoc("charly"));
      await seedDoc(env, "workspaces/charly", workspaceDoc("charly"));
      const db = asUser(env, "charly");
      await assertSucceeds(getDoc(doc(db, "workspaces/charly")));
      await assertFails(updateDoc(doc(db, "workspaces/charly"), { name: "Otra" }));
    });

    it("con bodega pending o suspended no lee ni escribe nada dentro de ella", async () => {
      await seedDoc(env, "users/charly", userDoc("charly"));
      // Con la bodega activa, lo que ninguna fase abrió sigue cerrado.
      for (const status of ["pending", "suspended"]) {
        await seedDoc(env, "workspaces/charly", workspaceDoc("charly", { status }));
        await seedDoc(env, "workspaces/charly/products/p1", { name: "Tenis" });
        const db = asUser(env, "charly");
        await assertFails(getDoc(doc(db, "workspaces/charly/products/p1")));
        await assertFails(setDoc(doc(db, "workspaces/charly/products/p2"), { name: "x" }));
      }
      await seedDoc(env, "workspaces/charly", workspaceDoc("charly", { status: "active" }));
      await seedDoc(env, "workspaces/charly/sinAbrir/s1", { qty: 1 });
      const db = asUser(env, "charly");
      await assertSucceeds(getDoc(doc(db, "workspaces/charly/products/p1")));
      await assertFails(getDoc(doc(db, "workspaces/charly/sinAbrir/s1")));
    });

    it("el dueño de una bodega activa cambia sus ajustes; el nombre y el estado, nunca", async () => {
      await seedDoc(env, "users/charly", userDoc("charly"));
      await seedDoc(env, "workspaces/charly", workspaceDoc("charly", { status: "active" }));
      const db = asUser(env, "charly");
      await assertSucceeds(
        updateDoc(doc(db, "workspaces/charly"), { settings: { a: 1 }, updatedAt: 2 }),
      );
      // Ajustes 5: el nombre y el enlace van por /api/workspace/identity (un solo cambio).
      await assertFails(
        updateDoc(doc(db, "workspaces/charly"), { name: "Bodega Charly", updatedAt: 2 }),
      );
      await assertFails(
        updateDoc(doc(db, "workspaces/charly"), { identityChangeCount: 0, updatedAt: 2 }),
      );
      await assertFails(updateDoc(doc(db, "workspaces/charly"), { status: "pending" }));
      await assertFails(updateDoc(doc(db, "workspaces/charly"), { suspendedReason: "nada" }));
      await assertFails(updateDoc(doc(db, "workspaces/charly"), { name: "" }));
      // La marca (Fase 13) sólo la escribe `/api/workspace/theme`, que valida el logo.
      await assertFails(
        updateDoc(doc(db, "workspaces/charly"), { theme: { primary: "#ff0000" }, updatedAt: 3 }),
      );
      // Las banderas por bodega (Fase 15) sólo las pone el super admin por /api.
      await assertFails(
        updateDoc(doc(db, "workspaces/charly"), {
          featureOverrides: { enableSales: true },
          updatedAt: 4,
        }),
      );
      // Ni se mete solo a un piloto (Fase 18, D-18.1).
      await assertFails(
        updateDoc(doc(db, "workspaces/charly"), {
          featurePilots: ["enableOnlinePayments"],
          updatedAt: 5,
        }),
      );
    });

    it("el dueño de una bodega suspendida la ve pero no la reactiva", async () => {
      await seedDoc(env, "users/charly", userDoc("charly"));
      await seedDoc(env, "workspaces/charly", workspaceDoc("charly", { status: "suspended" }));
      const db = asUser(env, "charly");
      await assertSucceeds(getDoc(doc(db, "workspaces/charly")));
      await assertFails(updateDoc(doc(db, "workspaces/charly"), { status: "active" }));
    });

    it("un usuario suspendido no lee ni su propia bodega", async () => {
      await seedDoc(env, "users/charly", userDoc("charly", { status: "suspended" }));
      await seedDoc(env, "workspaces/charly", workspaceDoc("charly", { status: "active" }));
      await assertFails(getDoc(doc(asUser(env, "charly"), "workspaces/charly")));
    });

    it("nadie lee una bodega ajena ni lista bodegas, salvo el super admin", async () => {
      await seedDoc(env, "users/charly", userDoc("charly"));
      await seedDoc(env, "users/elias", userDoc("elias", { roles: ["admin"] }));
      await seedDoc(env, "workspaces/hector", workspaceDoc("hector", { status: "active" }));
      await assertFails(getDoc(doc(asUser(env, "charly"), "workspaces/hector")));
      await assertFails(getDocs(collection(asUser(env, "charly"), "workspaces")));
      await assertFails(getDoc(doc(asAnon(env), "workspaces/hector")));

      const admin = asUser(env, "elias");
      await assertSucceeds(getDoc(doc(admin, "workspaces/hector")));
      await assertSucceeds(getDocs(collection(admin, "workspaces")));
      // Aprobar o suspender va por /api: ni el super admin cambia el estado desde el cliente.
      await assertFails(updateDoc(doc(admin, "workspaces/hector"), { status: "suspended" }));
      await assertFails(
        updateDoc(doc(admin, "workspaces/hector"), { featureOverrides: { enableSales: false } }),
      );
      await assertFails(
        updateDoc(doc(admin, "workspaces/hector"), { featurePilots: ["enableOnlinePayments"] }),
      );
    });
  });

  describe("appConfig/featureFlags", () => {
    it("cualquiera lee las banderas; sólo el super admin las escribe, y sólo booleanos", async () => {
      await seedDoc(env, "appConfig/featureFlags", { requireWorkspaceApproval: true });
      await seedDoc(env, "users/charly", userDoc("charly"));
      await seedDoc(env, "users/elias", userDoc("elias", { roles: ["admin"] }));
      await assertSucceeds(getDoc(doc(asAnon(env), "appConfig/featureFlags")));
      await assertFails(
        setDoc(doc(asUser(env, "charly"), "appConfig/featureFlags"), {
          requireWorkspaceApproval: false,
        }),
      );
      const admin = asUser(env, "elias");
      await assertSucceeds(
        setDoc(doc(admin, "appConfig/featureFlags"), { requireWorkspaceApproval: false }),
      );
      // Fase 17: la bandera de datos de pago también es conocida.
      await assertSucceeds(
        setDoc(doc(admin, "appConfig/featureFlags"), { enablePaymentDetails: false }),
      );
      // Fase 18: cobro en línea y su piloto (D-18.1), también sólo booleanos.
      await assertSucceeds(
        setDoc(doc(admin, "appConfig/featureFlags"), {
          enableOnlinePayments: false,
          pilotEnableOnlinePayments: true,
        }),
      );
      await assertFails(
        setDoc(doc(admin, "appConfig/featureFlags"), { pilotEnableOnlinePayments: ["charly"] }),
      );
      await assertFails(setDoc(doc(admin, "appConfig/featureFlags"), { enableSales: "si" }));
      await assertFails(setDoc(doc(admin, "appConfig/featureFlags"), { otraCosa: true }));
    });

    it("otros documentos de appConfig y colecciones desconocidas siguen cerrados", async () => {
      await seedDoc(env, "users/elias", userDoc("elias", { roles: ["admin"] }));
      await seedDoc(env, "appConfig/secreto", { x: 1 });
      const admin = asUser(env, "elias");
      await assertFails(getDoc(doc(admin, "appConfig/secreto")));
      await assertFails(setDoc(doc(admin, "cualquier/cosa"), { x: 1 }));
      await assertFails(getDoc(doc(asAnon(env), "cualquier/cosa")));
    });
  });
});
