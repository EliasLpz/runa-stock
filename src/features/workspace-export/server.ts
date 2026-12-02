import "server-only";
import type { Firestore } from "firebase-admin/firestore";
import { buildAccountExport, type RawAccount } from "./model/build-account-export";
import { buildWorkspaceExport, type Doc, type RawWorkspace } from "./model/build-export";

const SUBCOLLECTIONS = [
  "branches",
  "members",
  "people",
  "customerLinks",
  "products",
  "productPricing",
  "productCosts",
  "locationPrices",
  "stock",
  "units",
  "purchaseOrders",
  "transfers",
  "sales",
  "quotations",
  "tickets",
  "branchRequests",
  "branchLedger",
  "branchBalances",
  "repairs",
  "stockMovements",
  "pdfSettings",
  "pdfConditions",
  "paymentAccounts",
] as const satisfies ReadonlyArray<keyof RawWorkspace>;

/**
 * Lee la bodega entera con el Admin SDK y la arma para entregarla (Ajustes 9). Quién puede pedirla
 * lo decide la ruta (`/api/workspace/export`); aquí sólo se lee y se traduce.
 */
export async function exportWorkspace(db: Firestore, workspaceId: string, now = Date.now()) {
  const ref = db.collection("workspaces").doc(workspaceId);
  const toDocs = (snapshot: FirebaseFirestore.QuerySnapshot): Doc[] =>
    snapshot.docs.map((document) => ({ id: document.id, data: document.data() }));

  const [workspace, owner, storefronts, ...collections] = await Promise.all([
    ref.get(),
    db.collection("users").doc(workspaceId).get(),
    db.collection("storefronts").where("workspaceId", "==", workspaceId).get(),
    ...SUBCOLLECTIONS.map((name) => ref.collection(name).get()),
  ]);
  const raw = {
    workspace: workspace.data() ?? {},
    owner: owner.data() ?? {},
    storefronts: toDocs(storefronts),
    ...Object.fromEntries(SUBCOLLECTIONS.map((name, index) => [name, toDocs(collections[index])])),
  } as RawWorkspace;
  return buildWorkspaceExport(raw, now);
}

/**
 * Lee una cuenta con el Admin SDK y la arma para entregarla antes de eliminarla (30-nov-2026): su
 * perfil, las bodegas donde trabaja (con los nombres de sus lugares) y sus invitaciones
 * pendientes. `null` si no hay perfil. Quién puede pedirla lo decide la ruta.
 */
export async function exportAccount(db: Firestore, uid: string, now = Date.now()) {
  const profile = (await db.collection("users").doc(uid).get()).data();
  if (!profile) return null;
  const branchesOf = async (workspaceId: string) =>
    (await db.collection("workspaces").doc(workspaceId).collection("branches").get()).docs.map(
      (document) => ({ id: document.id, data: document.data() }),
    );

  const memberships = Array.isArray(profile.memberships)
    ? (profile.memberships as Array<{ workspaceId?: unknown }>)
    : [];
  const workspaces: RawAccount["workspaces"] = [];
  for (const entry of memberships) {
    if (typeof entry?.workspaceId !== "string") continue;
    const ref = db.collection("workspaces").doc(entry.workspaceId);
    const [workspace, member] = await Promise.all([
      ref.get(),
      ref.collection("members").doc(uid).get(),
    ]);
    if (!workspace.exists || !member.exists) continue;
    workspaces.push({
      workspace: workspace.data() ?? {},
      member: member.data() ?? {},
      branches: await branchesOf(entry.workspaceId),
    });
  }

  const email = typeof profile.email === "string" ? profile.email.toLowerCase() : "";
  const invites: RawAccount["invites"] = [];
  if (email) {
    const found = await db.collection("invites").where("email", "==", email).get();
    for (const document of found.docs) {
      const invite = document.data();
      const workspaceId = typeof invite.workspaceId === "string" ? invite.workspaceId : null;
      invites.push({ invite, branches: workspaceId ? await branchesOf(workspaceId) : [] });
    }
  }
  return buildAccountExport({ profile, workspaces, invites }, now);
}
