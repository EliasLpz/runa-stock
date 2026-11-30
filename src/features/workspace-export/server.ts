import "server-only";
import type { Firestore } from "firebase-admin/firestore";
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
