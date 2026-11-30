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
import { quotationSchema, type Quotation } from "../model/schema";

/** Tope de la lista de cotizaciones por ubicación (las más recientes). */
export const QUOTATIONS_PAGE_SIZE = 300;

function quotationsRef(workspaceId: string) {
  return collection(firestore, "workspaces", workspaceId, "quotations");
}

export function parseQuotation(id: string, data: DocumentData | undefined): Quotation | null {
  if (!data) return null;
  const parsed = quotationSchema.safeParse({ ...data, id });
  return parsed.success ? parsed.data : null;
}

/** Cotizaciones de una ubicación (lo que las reglas dejan leer: su `locationId`). */
export function subscribeQuotations(
  workspaceId: string,
  locationId: string,
  onChange: (quotations: Quotation[]) => void,
  onError: (error: Error) => void,
): () => void {
  return onSnapshot(
    query(
      quotationsRef(workspaceId),
      where("locationId", "==", locationId),
      orderBy("createdAt", "desc"),
      limit(QUOTATIONS_PAGE_SIZE),
    ),
    (snapshot) =>
      onChange(
        snapshot.docs
          .map((document) => parseQuotation(document.id, document.data()))
          .filter((quotation): quotation is Quotation => quotation !== null),
      ),
    onError,
  );
}

export function subscribeQuotation(
  workspaceId: string,
  quotationId: string,
  onChange: (quotation: Quotation | null) => void,
  onError: (error: Error) => void,
): () => void {
  return onSnapshot(
    doc(quotationsRef(workspaceId), quotationId),
    (snapshot) => onChange(parseQuotation(snapshot.id, snapshot.data())),
    onError,
  );
}
