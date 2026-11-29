import { collection, doc, onSnapshot, orderBy, query } from "firebase/firestore";
import { firestore } from "@/shared/api/firebase";
import { purchaseOrderSchema, type PurchaseOrder } from "../model/schema";

/** `full`: la orden con costos (admin de la principal); si no, el espejo sin costos. */
function ordersRef(workspaceId: string, full: boolean) {
  return collection(
    firestore,
    "workspaces",
    workspaceId,
    full ? "purchaseOrders" : "purchaseOrderViews",
  );
}

export function parsePurchaseOrder(
  id: string,
  data: Record<string, unknown> | undefined,
): PurchaseOrder | null {
  if (!data) return null;
  const parsed = purchaseOrderSchema.safeParse({ ...data, id });
  return parsed.success ? parsed.data : null;
}

export function subscribePurchaseOrders(
  workspaceId: string,
  full: boolean,
  onChange: (orders: PurchaseOrder[]) => void,
  onError: (error: Error) => void,
): () => void {
  return onSnapshot(
    query(ordersRef(workspaceId, full), orderBy("createdAt", "desc")),
    (snapshot) =>
      onChange(
        snapshot.docs
          .map((document) => parsePurchaseOrder(document.id, document.data()))
          .filter((order): order is PurchaseOrder => order !== null),
      ),
    onError,
  );
}

export function subscribePurchaseOrder(
  workspaceId: string,
  orderId: string,
  full: boolean,
  onChange: (order: PurchaseOrder | null) => void,
  onError: (error: Error) => void,
): () => void {
  return onSnapshot(
    doc(ordersRef(workspaceId, full), orderId),
    (snapshot) => onChange(parsePurchaseOrder(snapshot.id, snapshot.data())),
    onError,
  );
}
