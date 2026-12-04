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
import { afterAll, beforeAll, describe, it } from "vitest";
import { asUser, createRulesTestEnv, seedDoc, userDoc, workspaceDoc } from "./helpers";

/**
 * Fase 25 · campañas y novedades: `marketing` del cliente sólo lo escribe el servidor; las
 * campañas las lee el admin de su ubicación; el tope del mes lo ve la bodega; las novedades, el
 * super admin; las fichas de baja y de entrega son sólo del servidor.
 */
const WID = "bodega";
const LINK = `workspaces/${WID}/customerLinks/norte__c1`;
const CAMPAIGN = `workspaces/${WID}/campaigns/k1`;
const USAGE = `workspaces/${WID}/campaignUsage/2026-12`;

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

const marketing = {
  optIn: false,
  email: "c1@test.mx",
  at: 1,
  source: "store",
  optOutAt: 2,
  optOutReason: "link",
  token: "t".repeat(24),
};

describe("Fase 25 · campañas y novedades", () => {
  let env: RulesTestEnvironment;

  beforeAll(async () => {
    env = await createRulesTestEnv();
    for (const uid of [WID, "adminnorte", "ventasnorte", "sur"]) {
      await seedDoc(env, `users/${uid}`, userDoc(uid));
    }
    await seedDoc(env, "users/elias", userDoc("elias", { roles: ["admin"] }));
    await seedDoc(env, `workspaces/${WID}`, workspaceDoc(WID, { status: "active" }));
    await seedDoc(env, `workspaces/${WID}/branches/norte`, { name: "Norte" });
    await seedDoc(
      env,
      `workspaces/${WID}/members/adminnorte`,
      member("adminnorte", { norte: "admin" }),
    );
    await seedDoc(
      env,
      `workspaces/${WID}/members/ventasnorte`,
      member("ventasnorte", { norte: "ventas" }),
    );
    await seedDoc(env, `workspaces/${WID}/members/sur`, member("sur", { sur: "admin" }));
    await seedDoc(env, LINK, {
      personId: "c1",
      locationId: "norte",
      name: "Cliente",
      phone: "5512345678",
      email: "c1@test.mx",
      address: null,
      location: null,
      notes: null,
      discountPct: null,
      discountReason: null,
      createdAt: 1,
      createdBy: "adminnorte",
      archivedAt: null,
      marketing,
    });
    await seedDoc(env, CAMPAIGN, { locationId: "norte", subject: "Hola", createdAt: 1 });
    await seedDoc(env, USAGE, { count: 10 });
    await seedDoc(env, "platformAnnouncements/a1", { title: "1.9", createdAt: 1 });
    await seedDoc(env, "marketingUnsubscribes/tok", { workspaceId: WID, linkId: "norte__c1" });
    await seedDoc(env, "campaignDeliveries/re_1", { workspaceId: WID, linkId: "norte__c1" });
  });
  afterAll(async () => {
    await env.clearFirestore();
    await env.cleanup();
  });

  it("quien vende edita al cliente pero no toca sus promociones", async () => {
    const db = asUser(env, "ventasnorte");
    await assertSucceeds(updateDoc(doc(db, LINK), { phone: "5599999999", updatedAt: 3 }));
    await assertFails(updateDoc(doc(db, LINK), { marketing: { ...marketing, optIn: true } }));
    await assertFails(updateDoc(doc(asUser(env, WID), LINK), { marketing: null }));
  });

  it("el admin de la principal no crea un cliente con promociones desde el Directorio", async () => {
    await assertFails(
      setDoc(doc(asUser(env, WID), `workspaces/${WID}/customerLinks/main__c2`), {
        personId: "c2",
        locationId: "main",
        name: "Otro",
        createdAt: 1,
        createdBy: WID,
        archivedAt: null,
        marketing: { ...marketing, optIn: true },
      }),
    );
  });

  it("las campañas las lee el admin de su ubicación; nadie las escribe", async () => {
    const mine = query(
      collection(asUser(env, "adminnorte"), `workspaces/${WID}/campaigns`),
      where("locationId", "==", "norte"),
    );
    await assertSucceeds(getDocs(mine));
    await assertSucceeds(getDoc(doc(asUser(env, WID), CAMPAIGN)));
    await assertFails(getDoc(doc(asUser(env, "ventasnorte"), CAMPAIGN)));
    await assertFails(getDoc(doc(asUser(env, "sur"), CAMPAIGN)));
    await assertFails(setDoc(doc(asUser(env, "adminnorte"), `workspaces/${WID}/campaigns/k2`), {}));
  });

  it("el tope del mes lo ve la bodega; nadie lo escribe", async () => {
    await assertSucceeds(getDoc(doc(asUser(env, "ventasnorte"), USAGE)));
    await assertFails(updateDoc(doc(asUser(env, WID), USAGE), { count: 0 }));
  });

  it("las novedades las lee sólo el super admin; baja y entregas son del servidor", async () => {
    await assertSucceeds(getDoc(doc(asUser(env, "elias"), "platformAnnouncements/a1")));
    await assertFails(getDoc(doc(asUser(env, WID), "platformAnnouncements/a1")));
    await assertFails(setDoc(doc(asUser(env, "elias"), "platformAnnouncements/a2"), {}));
    await assertFails(getDoc(doc(asUser(env, WID), "marketingUnsubscribes/tok")));
    await assertFails(getDoc(doc(asUser(env, "elias"), "campaignDeliveries/re_1")));
  });
});
