import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
  type DocumentData,
} from "firebase/firestore";
import { firestore } from "@/shared/api/firebase";
import { saleSchema, type Sale } from "../model/schema";

/** Tope de la lista de ventas por ubicación (los reportes de la Fase 9 agregan aparte). */
export const SALES_PAGE_SIZE = 300;

function salesRef(workspaceId: string) {
  return collection(firestore, "workspaces", workspaceId, "sales");
}

export function parseSale(id: string, data: DocumentData | undefined): Sale | null {
  if (!data) return null;
  const parsed = saleSchema.safeParse({ ...data, id });
  return parsed.success ? parsed.data : null;
}

/** Ventas de una ubicación desde `sinceMs` (lo que las reglas dejan leer: su `locationId`). */
export function subscribeSales(
  workspaceId: string,
  locationId: string,
  sinceMs: number,
  onChange: (sales: Sale[]) => void,
  onError: (error: Error) => void,
): () => void {
  return onSnapshot(
    query(
      salesRef(workspaceId),
      where("locationId", "==", locationId),
      where("createdAt", ">=", sinceMs),
      orderBy("createdAt", "desc"),
      limit(SALES_PAGE_SIZE),
    ),
    (snapshot) =>
      onChange(
        snapshot.docs
          .map((document) => parseSale(document.id, document.data()))
          .filter((sale): sale is Sale => sale !== null),
      ),
    onError,
  );
}

export function subscribeSale(
  workspaceId: string,
  saleId: string,
  onChange: (sale: Sale | null) => void,
  onError: (error: Error) => void,
): () => void {
  return onSnapshot(
    doc(salesRef(workspaceId), saleId),
    (snapshot) => onChange(parseSale(snapshot.id, snapshot.data())),
    onError,
  );
}
