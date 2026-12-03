import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { collection, doc, getDoc, getDocs, query, setDoc, where } from "firebase/firestore";
import { afterAll, beforeAll, describe, it } from "vitest";
import { asUser, createRulesTestEnv, seedDoc, userDoc, workspaceDoc } from "./helpers";

/**
 * Fase 22 · cuadre contra el reporte de liberaciones de Mercado Pago (D-22.5): el estado del
 * reporte (`paymentSettlementRuns/{locationId}`) y los renglones (`paymentSettlements/{id}`) los
 * lee sólo el admin de esa ubicación (en un punto, ni el dueño), como la cuenta (D-P3). Sólo los
 * escribe el servidor.
 */
const WID = "bodega";
const OTHER = "otra";
const RUN_NORTE = `workspaces/${WID}/paymentSettlementRuns/norte`;
const RUN_MAIN = `workspaces/${WID}/paymentSettlementRuns/main`;
const ROW_NORTE = `workspaces/${WID}/paymentSettlements/r-norte`;
const ROW_MAIN = `workspaces/${WID}/paymentSettlements/r-main`;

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

const run = {
  provider: "mercadopago",
  taskId: "1",
  beginDate: 1,
  endDate: 2,
  status: "requested",
  requestedAt: 1,
  requestedByName: "Charly",
  processedAt: null,
  rows: 0,
  matchedRows: 0,
  error: null,
};

function row(locationId: string) {
  return {
    locationId,
    matched: true,
    intentId: "i1",
    target: null,
    folio: "V-0001",
    description: "payment",
    sourceId: "111",
    grossCents: 10000,
    feeCents: 400,
    taxesCents: 0,
    netCents: 9600,
    releasedAt: 1,
    paymentMethodType: "credit_card",
    runAt: 1,
  };
}

describe("Fase 22 · depósitos y comisiones", () => {
  let env: RulesTestEnvironment;

  beforeAll(async () => {
    env = await createRulesTestEnv();
    for (const uid of [WID, OTHER, "adminmain", "ventasmain", "adminnorte", "ventasnorte"]) {
      await seedDoc(env, `users/${uid}`, userDoc(uid));
    }
    await seedDoc(env, `workspaces/${WID}`, workspaceDoc(WID, { status: "active" }));
    await seedDoc(env, `workspaces/${OTHER}`, workspaceDoc(OTHER, { status: "active" }));
    await seedDoc(env, `workspaces/${WID}/branches/norte`, { name: "Norte" });
    const members: Array<[string, Record<string, string>]> = [
      ["adminmain", { main: "admin" }],
      ["ventasmain", { main: "ventas" }],
      ["adminnorte", { norte: "admin" }],
      ["ventasnorte", { norte: "ventas" }],
    ];
    for (const [uid, access] of members) {
      await seedDoc(env, `workspaces/${WID}/members/${uid}`, member(uid, access));
    }
    await seedDoc(env, RUN_NORTE, run);
    await seedDoc(env, RUN_MAIN, run);
    await seedDoc(env, ROW_NORTE, row("norte"));
    await seedDoc(env, ROW_MAIN, row("main"));
  });
  afterAll(async () => {
    await env.clearFirestore();
    await env.cleanup();
  });

  it("el estado del reporte lo lee sólo el admin de esa ubicación", async () => {
    await assertSucceeds(getDoc(doc(asUser(env, "adminnorte"), RUN_NORTE)));
    await assertSucceeds(getDoc(doc(asUser(env, WID), RUN_MAIN)));
    await assertSucceeds(getDoc(doc(asUser(env, "adminmain"), RUN_MAIN)));
    await assertFails(getDoc(doc(asUser(env, WID), RUN_NORTE)));
    await assertFails(getDoc(doc(asUser(env, "ventasnorte"), RUN_NORTE)));
    await assertFails(getDoc(doc(asUser(env, "ventasmain"), RUN_MAIN)));
    await assertFails(getDoc(doc(asUser(env, "adminnorte"), RUN_MAIN)));
    await assertFails(getDoc(doc(asUser(env, OTHER), RUN_MAIN)));
  });

  it("los renglones se consultan por ubicación y sólo por su admin", async () => {
    const settlements = (uid: string, locationId: string) =>
      getDocs(
        query(
          collection(asUser(env, uid), `workspaces/${WID}/paymentSettlements`),
          where("locationId", "==", locationId),
        ),
      );
    await assertSucceeds(settlements("adminnorte", "norte"));
    await assertSucceeds(settlements(WID, "main"));
    await assertFails(settlements(WID, "norte"));
    await assertFails(settlements("ventasnorte", "norte"));
    await assertFails(settlements("adminnorte", "main"));
    await assertFails(
      getDocs(collection(asUser(env, "adminnorte"), `workspaces/${WID}/paymentSettlements`)),
    );
    await assertFails(getDoc(doc(asUser(env, "ventasmain"), ROW_MAIN)));
  });

  it("nadie los escribe desde el cliente", async () => {
    for (const uid of [WID, "adminnorte"]) {
      await assertFails(setDoc(doc(asUser(env, uid), RUN_NORTE), run));
      await assertFails(setDoc(doc(asUser(env, uid), ROW_NORTE), row("norte")));
    }
    await assertFails(setDoc(doc(asUser(env, WID), ROW_MAIN), row("main")));
  });
});
