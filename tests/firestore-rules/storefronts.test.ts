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
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { afterAll, afterEach, beforeAll, beforeEach, describe, it } from "vitest";
import { asAnon, asUser, createRulesTestEnv, seedDoc, userDoc, workspaceDoc } from "./helpers";

/** Fase 12 · tiendas y tickets: alta anónima validada; el equipo mueve sin tocar lo terminal. */
const WID = "charly";
const W = `workspaces/${WID}`;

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

function ticket(extra: Record<string, unknown> = {}) {
  return {
    storefrontId: `${WID}__tia`,
    locationId: "tia",
    status: "new",
    customerName: "Lupita",
    customerPhone: "5512345678",
    note: null,
    lines: [{ productId: "cable", name: "Cable", qty: 2, priceCents: 15000 }],
    totalCents: 30000,
    createdAt: serverTimestamp(),
    ...extra,
  };
}

describe("Fase 12 · tiendas y tickets", () => {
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
    for (const uid of [WID, "ops", "vendedor", "primo", "tia", "tiaops", "papas"]) {
      await seedDoc(env, `users/${uid}`, userDoc(uid));
    }
    await seedDoc(env, W, workspaceDoc(WID, { status: "active" }));
    await seedDoc(env, `${W}/members/ops`, member("ops", { main: "operaciones" }));
    await seedDoc(env, `${W}/members/vendedor`, member("vendedor", { main: "ventas" }));
    await seedDoc(env, `${W}/members/primo`, member("primo", { main: "admin" }));
    await seedDoc(env, `${W}/members/tia`, member("tia", { tia: "ventas" }));
    await seedDoc(env, `${W}/members/tiaops`, member("tiaops", { tia: "operaciones" }));
    await seedDoc(env, `${W}/members/papas`, member("papas", { papas: "ventas" }));
    await seedDoc(env, `storefronts/${WID}__tia`, {
      workspaceId: WID,
      locationId: "tia",
      isOpen: true,
    });
    await seedDoc(env, `storefronts/${WID}__papas`, {
      workspaceId: WID,
      locationId: "papas",
      isOpen: false,
    });
    await seedDoc(env, `${W}/tickets/t1`, { ...ticket(), createdAt: 1 });
    await seedDoc(env, `${W}/tickets/t2`, { ...ticket(), status: "delivered", createdAt: 2 });
  });

  it("un visitante sin cuenta levanta un ticket válido en una tienda abierta", async () => {
    const anon = asAnon(env);
    await assertSucceeds(setDoc(doc(anon, `${W}/tickets/n1`), ticket()));
    await assertFails(
      setDoc(
        doc(anon, `${W}/tickets/n2`),
        ticket({ storefrontId: `${WID}__papas`, locationId: "papas" }),
      ),
    );
    await assertFails(setDoc(doc(anon, `${W}/tickets/n3`), ticket({ status: "delivered" })));
    await assertFails(setDoc(doc(anon, `${W}/tickets/n4`), ticket({ saleId: "s1" })));
    await assertFails(setDoc(doc(anon, `${W}/tickets/n5`), ticket({ createdAt: 5 })));
    await assertFails(setDoc(doc(anon, `${W}/tickets/n6`), ticket({ lines: [] })));
    await assertFails(setDoc(doc(anon, `${W}/tickets/n7`), ticket({ customerName: "x" })));
  });

  it("el visitante no se pone entrega, cobro ni pedido en línea (los escribe el servidor, Fase 18)", async () => {
    const anon = asAnon(env);
    await assertFails(
      setDoc(
        doc(anon, `${W}/tickets/f1`),
        ticket({ fulfillment: { method: "delivery", address: null, feeCents: 0, costMode: null } }),
      ),
    );
    await assertFails(setDoc(doc(anon, `${W}/tickets/f2`), ticket({ orderIntentId: "i1" })));
    await assertFails(
      setDoc(doc(anon, `${W}/tickets/f3`), ticket({ payment: { status: "paid" } })),
    );
    await assertFails(setDoc(doc(anon, `${W}/tickets/f4`), ticket({ shippingTracking: "DHL" })));
  });

  it("quien vende anota la paquetería y guía; nada más del envío (Fase 18.4)", async () => {
    const tracking = (uid: string, value: unknown, extra: Record<string, unknown> = {}) =>
      updateDoc(doc(asUser(env, uid), `${W}/tickets/t1`), {
        shippingTracking: value,
        updatedAt: serverTimestamp(),
        updatedByName: "Tía",
        ...extra,
      });
    await assertSucceeds(tracking("tia", "Estafeta 123456"));
    await assertSucceeds(tracking("tia", null));
    await assertFails(tracking("tia", "x".repeat(121)));
    await assertFails(tracking("tia", 5));
    await assertFails(tracking("papas", "DHL"));
    await assertFails(tracking("tiaops", "DHL"));
    await assertFails(tracking("tia", "DHL", { fulfillment: null }));
    await assertFails(tracking("tia", "DHL", { orderIntentId: null }));
  });

  it("el permiso de avisos por WhatsApp es opcional y sólo sí/no (Fase 20)", async () => {
    const anon = asAnon(env);
    await assertSucceeds(setDoc(doc(anon, `${W}/tickets/w1`), ticket({ whatsappOptIn: true })));
    await assertSucceeds(setDoc(doc(anon, `${W}/tickets/w2`), ticket({ whatsappOptIn: false })));
    await assertFails(setDoc(doc(anon, `${W}/tickets/w3`), ticket({ whatsappOptIn: "sí" })));
  });

  it("el correo del cliente es opcional y, si viene, tiene forma de correo (fase 2)", async () => {
    const anon = asAnon(env);
    await assertSucceeds(
      setDoc(doc(anon, `${W}/tickets/e1`), ticket({ customerEmail: "lupita@correo.mx" })),
    );
    await assertFails(setDoc(doc(anon, `${W}/tickets/e2`), ticket({ customerEmail: "no-es" })));
    await assertFails(setDoc(doc(anon, `${W}/tickets/e3`), ticket({ customerEmail: null })));
    await assertFails(
      setDoc(doc(anon, `${W}/tickets/e4`), ticket({ customerEmail: `${"a".repeat(120)}@x.mx` })),
    );
  });

  it("el visitante no lee tickets ni la tienda; el equipo sí, según su ubicación", async () => {
    const anon = asAnon(env);
    await assertFails(getDoc(doc(anon, `${W}/tickets/t1`)));
    await assertFails(getDoc(doc(anon, `storefronts/${WID}__tia`)));
    await assertFails(getDoc(doc(anon, `publicListings/${WID}__tia__cable`)));
    await assertSucceeds(getDoc(doc(asUser(env, "tia"), `${W}/tickets/t1`)));
    await assertSucceeds(getDoc(doc(asUser(env, "tiaops"), `${W}/tickets/t1`)));
    await assertFails(getDoc(doc(asUser(env, "papas"), `${W}/tickets/t1`)));
    // Cada ubicación es independiente (1-dic-2026): la principal no ve los tickets de un punto,
    // ni su admin; el dueño sí (es admin en todas).
    await assertFails(getDoc(doc(asUser(env, "ops"), `${W}/tickets/t1`)));
    await assertFails(getDoc(doc(asUser(env, "primo"), `${W}/tickets/t1`)));
    await assertSucceeds(getDoc(doc(asUser(env, WID), `${W}/tickets/t1`)));
    await assertFails(getDocs(collection(asUser(env, "vendedor"), `${W}/tickets`)));
    await assertSucceeds(
      getDocs(
        query(
          collection(asUser(env, "vendedor"), `${W}/tickets`),
          where("locationId", "==", "main"),
        ),
      ),
    );
    await assertSucceeds(
      getDocs(
        query(collection(asUser(env, "tia"), `${W}/tickets`), where("locationId", "==", "tia")),
      ),
    );
    // El aviso del menú (Ajustes 9): sólo los nuevos de su ubicación, también en la principal.
    const fresh = (uid: string, loc: string | null) =>
      getDocs(
        loc
          ? query(
              collection(asUser(env, uid), `${W}/tickets`),
              where("locationId", "==", loc),
              where("status", "==", "new"),
            )
          : query(collection(asUser(env, uid), `${W}/tickets`), where("status", "==", "new")),
      );
    await assertSucceeds(fresh("tia", "tia"));
    await assertFails(fresh("tia", null));
    await assertFails(fresh("vendedor", null));
    await assertSucceeds(fresh("vendedor", "main"));
    await assertSucceeds(getDoc(doc(asUser(env, "tia"), `storefronts/${WID}__tia`)));
    await assertFails(getDoc(doc(asUser(env, "papas"), `storefronts/${WID}__tia`)));
    await assertFails(
      setDoc(doc(asUser(env, WID), `storefronts/${WID}__main`), {
        workspaceId: WID,
        locationId: "main",
      }),
    );
  });

  it("la tienda que aún no se guarda se puede escuchar por su llave (Ajustes 5)", async () => {
    await seedDoc(env, `${W}/members/nuevo`, member("nuevo", { nuevo: "ventas" }));
    await seedDoc(env, "users/nuevo", userDoc("nuevo"));
    await assertSucceeds(getDoc(doc(asUser(env, "nuevo"), `storefronts/${WID}__nuevo`)));
    await assertFails(getDoc(doc(asUser(env, "papas"), `storefronts/${WID}__nuevo`)));
    await assertFails(getDoc(doc(asAnon(env), `storefronts/${WID}__nuevo`)));
    await assertFails(getDoc(doc(asUser(env, "nuevo"), `storefronts/otra__nuevo`)));
  });

  it("el precio del punto lo fijan admin y ventas del punto; lo leen el punto y la principal", async () => {
    const price = (uid: string, extra: Record<string, unknown> = {}) => ({
      locationId: "tia",
      productId: "cable",
      priceCents: 15000,
      updatedAt: 1,
      updatedBy: uid,
      updatedByName: null,
      ...extra,
    });
    const path = `${W}/locationPrices/tia__cable`;
    await assertSucceeds(setDoc(doc(asUser(env, "tia"), path), price("tia")));
    await assertFails(setDoc(doc(asUser(env, "tiaops"), path), price("tiaops")));
    await assertFails(setDoc(doc(asUser(env, "papas"), path), price("papas")));
    await assertFails(setDoc(doc(asUser(env, "tia"), path), price("tia", { priceCents: -1 })));
    await assertFails(setDoc(doc(asUser(env, "tia"), path), price("tia", { priceCents: 1.5 })));
    await assertFails(setDoc(doc(asUser(env, "tia"), path), price("papas")));
    await assertFails(
      setDoc(doc(asUser(env, "tia"), `${W}/locationPrices/tia__otro`), price("tia")),
    );
    // Ajustes 9: la principal también, con su gente de ventas o admin (operaciones no).
    await assertSucceeds(
      setDoc(
        doc(asUser(env, "vendedor"), `${W}/locationPrices/main__cable__parts`),
        price("vendedor", { locationId: "main", condition: "parts" }),
      ),
    );
    await assertFails(
      setDoc(
        doc(asUser(env, "ops"), `${W}/locationPrices/main__cable`),
        price("ops", { locationId: "main" }),
      ),
    );
    await assertFails(
      setDoc(
        doc(asUser(env, "tia"), `${W}/locationPrices/main__cable`),
        price("tia", { locationId: "main" }),
      ),
    );
    await assertSucceeds(getDoc(doc(asUser(env, "tiaops"), path)));
    await assertSucceeds(getDoc(doc(asUser(env, "ops"), path)));
    await assertFails(getDoc(doc(asUser(env, "papas"), path)));
    await assertSucceeds(
      getDocs(
        query(
          collection(asUser(env, "tia"), `${W}/locationPrices`),
          where("locationId", "==", "tia"),
        ),
      ),
    );
    await assertFails(deleteDoc(doc(asUser(env, "tiaops"), path)));
    await assertSucceeds(deleteDoc(doc(asUser(env, "tia"), path)));

    // Precio por condición: el id termina en la condición y la condición viaja en el documento.
    const detail = `${W}/locationPrices/tia__cable__detail`;
    await assertSucceeds(
      setDoc(doc(asUser(env, "tia"), detail), price("tia", { condition: "detail" })),
    );
    await assertFails(
      setDoc(doc(asUser(env, "tia"), detail), price("tia", { condition: "parts" })),
    );
    await assertFails(setDoc(doc(asUser(env, "tia"), detail), price("tia")));
    await assertFails(setDoc(doc(asUser(env, "tia"), path), price("tia", { condition: "detail" })));
    await assertFails(
      setDoc(
        doc(asUser(env, "tia"), `${W}/locationPrices/tia__cable__in_repair`),
        price("tia", { condition: "in_repair" }),
      ),
    );
    await assertFails(
      setDoc(
        doc(asUser(env, "tia"), `${W}/locationPrices/tia__cable__good`),
        price("tia", { condition: "good" }),
      ),
    );
    await assertSucceeds(deleteDoc(doc(asUser(env, "tia"), detail)));

    // Fase 26: Nuevo tiene su propio precio, con el mismo formato.
    const nuevo = `${W}/locationPrices/tia__cable__new`;
    await assertSucceeds(
      setDoc(doc(asUser(env, "tia"), nuevo), price("tia", { condition: "new" })),
    );
    await assertFails(
      setDoc(doc(asUser(env, "tia"), nuevo), price("tia", { condition: "detail" })),
    );
  });

  it("quien vende mueve el ticket; lo terminal y los campos del servidor no se tocan", async () => {
    const move = (uid: string, id: string, data: Record<string, unknown>) =>
      updateDoc(doc(asUser(env, uid), `${W}/tickets/${id}`), {
        updatedAt: serverTimestamp(),
        updatedByName: uid,
        ...data,
      });
    await assertSucceeds(move("tia", "t1", { status: "in_progress" }));
    await assertFails(move("tiaops", "t1", { status: "ready" }));
    await assertFails(move("vendedor", "t1", { status: "ready" }));
    // El admin de la principal ya no mueve los de un punto; el dueño sí.
    await assertFails(move("primo", "t1", { status: "ready" }));
    await assertSucceeds(move(WID, "t1", { status: "ready" }));
    await assertFails(move("tia", "t1", { status: "perdido" }));
    await assertFails(move("tia", "t1", { saleId: "s1" }));
    await assertFails(move("tia", "t1", { lines: [] }));
    await assertFails(move("tia", "t2", { status: "new" }));
  });

  it("se entrega sólo con su venta y no se cancela si la tiene o va con cotización", async () => {
    await seedDoc(env, `${W}/tickets/t3`, { ...ticket(), saleId: "s1", createdAt: 3 });
    await seedDoc(env, `${W}/tickets/t4`, { ...ticket(), quotationId: "q1", createdAt: 4 });
    const move = (id: string, status: string) =>
      updateDoc(doc(asUser(env, "tia"), `${W}/tickets/${id}`), {
        status,
        updatedAt: serverTimestamp(),
        updatedByName: "tia",
      });
    await assertFails(move("t1", "delivered"));
    await assertFails(move("t4", "delivered"));
    await assertFails(move("t3", "cancelled"));
    await assertFails(move("t4", "cancelled"));
    await assertSucceeds(move("t4", "ready"));
    await assertSucceeds(move("t3", "delivered"));
    await assertSucceeds(move("t1", "cancelled"));
  });
});
