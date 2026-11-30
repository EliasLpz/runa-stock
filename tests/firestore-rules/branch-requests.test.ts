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
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { afterAll, afterEach, beforeAll, beforeEach, describe, it } from "vitest";
import { asUser, createRulesTestEnv, seedDoc, userDoc, workspaceDoc } from "./helpers";

/** Fase 11 · solicitudes de punto: el punto pide o pregunta; la principal contesta o dice que no. */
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

function restock(uid: string, branchId = "tia") {
  return {
    branchId,
    branchName: "Tía",
    type: "restock",
    lines: [{ productId: "p1", productName: "Cable", condition: "good", qty: 3 }],
    text: null,
    status: "open",
    answer: null,
    answeredByName: null,
    answeredAt: null,
    transferId: null,
    createdBy: uid,
    createdByName: "Tía",
    createdAt: serverTimestamp(),
    updatedAt: null,
  };
}

function answer(status: string, text = "Mañana te lo mando") {
  return {
    status,
    answer: text,
    answeredByName: "Bodega",
    answeredAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

describe("Fase 11 · solicitudes de punto", () => {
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
    for (const uid of [WID, "ops", "vendedor", "tia", "tiaops", "otro"]) {
      await seedDoc(env, `users/${uid}`, userDoc(uid));
    }
    await seedDoc(env, W, workspaceDoc(WID, { status: "active" }));
    await seedDoc(env, `${W}/members/ops`, member("ops", { main: "operaciones" }));
    await seedDoc(env, `${W}/members/vendedor`, member("vendedor", { main: "ventas" }));
    await seedDoc(env, `${W}/members/tia`, member("tia", { tia: "ventas" }));
    await seedDoc(env, `${W}/members/tiaops`, member("tiaops", { tia: "operaciones" }));
    await seedDoc(env, `${W}/members/otro`, member("otro", { centro: "admin" }));
    await seedDoc(env, `${W}/branchRequests/r1`, {
      ...restock("tia"),
      createdAt: 1,
    });
    await seedDoc(env, `${W}/branchRequests/r2`, {
      ...restock("otro", "centro"),
      branchName: "Centro",
      createdAt: 2,
    });
    await seedDoc(env, `${W}/branchRequests/done`, {
      ...restock("tia"),
      status: "fulfilled",
      transferId: "t1",
      createdAt: 3,
    });
  });

  it("el punto ve las suyas; la principal ve todas", async () => {
    const tia = asUser(env, "tia");
    await assertSucceeds(getDoc(doc(tia, `${W}/branchRequests/r1`)));
    await assertFails(getDoc(doc(tia, `${W}/branchRequests/r2`)));
    await assertSucceeds(
      getDocs(
        query(
          collection(tia, `${W}/branchRequests`),
          where("branchId", "==", "tia"),
          orderBy("createdAt", "desc"),
          limit(200),
        ),
      ),
    );
    await assertFails(getDocs(collection(tia, `${W}/branchRequests`)));
    await assertSucceeds(getDocs(collection(asUser(env, "ops"), `${W}/branchRequests`)));
    await assertSucceeds(getDocs(collection(asUser(env, WID), `${W}/branchRequests`)));
  });

  it("cualquiera del punto pide para su punto, no para otro ni a nombre de otro", async () => {
    await assertSucceeds(
      setDoc(doc(asUser(env, "tiaops"), `${W}/branchRequests/n1`), restock("tiaops")),
    );
    await assertFails(
      setDoc(doc(asUser(env, "tia"), `${W}/branchRequests/n2`), restock("tia", "centro")),
    );
    await assertFails(setDoc(doc(asUser(env, "tia"), `${W}/branchRequests/n3`), restock("otro")));
    await assertFails(
      setDoc(doc(asUser(env, "vendedor"), `${W}/branchRequests/n4`), restock("vendedor", "main")),
    );
  });

  it("no se crea ya surtida, contestada ni sin líneas", async () => {
    const tia = asUser(env, "tia");
    await assertFails(
      setDoc(doc(tia, `${W}/branchRequests/n5`), { ...restock("tia"), status: "fulfilled" }),
    );
    await assertFails(
      setDoc(doc(tia, `${W}/branchRequests/n6`), { ...restock("tia"), answer: "ya" }),
    );
    await assertFails(setDoc(doc(tia, `${W}/branchRequests/n7`), { ...restock("tia"), lines: [] }));
    await assertFails(
      setDoc(doc(tia, `${W}/branchRequests/n8`), { ...restock("tia"), transferId: "t9" }),
    );
    await assertSucceeds(
      setDoc(doc(tia, `${W}/branchRequests/n9`), {
        ...restock("tia"),
        type: "ask",
        lines: [],
        text: "¿Llegan fundas?",
      }),
    );
    await assertFails(
      setDoc(doc(tia, `${W}/branchRequests/n10`), {
        ...restock("tia"),
        type: "ask",
        lines: [],
        text: null,
      }),
    );
  });

  it("admin y ventas de la principal contestan o dicen que no; operaciones y el punto no", async () => {
    await assertSucceeds(
      updateDoc(doc(asUser(env, "vendedor"), `${W}/branchRequests/r1`), answer("answered")),
    );
    await assertSucceeds(
      updateDoc(doc(asUser(env, WID), `${W}/branchRequests/r2`), answer("declined", "No hay")),
    );
    await assertFails(
      updateDoc(doc(asUser(env, "ops"), `${W}/branchRequests/r1`), answer("answered")),
    );
    await assertFails(
      updateDoc(doc(asUser(env, "tia"), `${W}/branchRequests/r1`), answer("answered")),
    );
  });

  it("surtida sólo la marca el servidor; cerradas no se reabren y nadie borra", async () => {
    const owner = asUser(env, WID);
    await assertFails(
      updateDoc(doc(owner, `${W}/branchRequests/r1`), {
        ...answer("fulfilled"),
      }),
    );
    await assertFails(
      updateDoc(doc(owner, `${W}/branchRequests/r1`), {
        ...answer("answered"),
        transferId: "t5",
      }),
    );
    await assertFails(updateDoc(doc(owner, `${W}/branchRequests/done`), answer("answered")));
    await assertFails(updateDoc(doc(owner, `${W}/branchRequests/r1`), answer("answered", "")));
    await assertFails(deleteDoc(doc(owner, `${W}/branchRequests/r1`)));
  });
});
