import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  where,
  type DocumentData,
} from "firebase/firestore";
import { firestore } from "@/shared/api/firebase";
import { transferSchema, type Transfer } from "../model/schema";

function transfersRef(workspaceId: string) {
  return collection(firestore, "workspaces", workspaceId, "transfers");
}

export function parseTransfer(id: string, data: DocumentData | undefined): Transfer | null {
  if (!data) return null;
  const parsed = transferSchema.safeParse({ ...data, id });
  return parsed.success ? parsed.data : null;
}

/** Todas (gente de la principal) o las de un punto (`toLocationId`), de la más nueva. */
export function subscribeTransfers(
  workspaceId: string,
  toLocationId: string | null,
  onChange: (transfers: Transfer[]) => void,
  onError: (error: Error) => void,
): () => void {
  const base = transfersRef(workspaceId);
  return onSnapshot(
    toLocationId
      ? query(base, where("toLocationId", "==", toLocationId), orderBy("createdAt", "desc"))
      : query(base, orderBy("createdAt", "desc")),
    (snapshot) =>
      onChange(
        snapshot.docs
          .map((document) => parseTransfer(document.id, document.data()))
          .filter((transfer): transfer is Transfer => transfer !== null),
      ),
    onError,
  );
}

export function subscribeTransfer(
  workspaceId: string,
  transferId: string,
  onChange: (transfer: Transfer | null) => void,
  onError: (error: Error) => void,
): () => void {
  return onSnapshot(
    doc(transfersRef(workspaceId), transferId),
    (snapshot) => onChange(parseTransfer(snapshot.id, snapshot.data())),
    onError,
  );
}

/** Últimos precios a punto de un punto: `{ productId: priceCents }` (quien asigna). */
export function subscribeBranchPrices(
  workspaceId: string,
  branchId: string,
  onChange: (prices: Record<string, number>) => void,
  onError: (error: Error) => void,
): () => void {
  return onSnapshot(
    query(
      collection(firestore, "workspaces", workspaceId, "branchPrices"),
      where("branchId", "==", branchId),
    ),
    (snapshot) =>
      onChange(
        Object.fromEntries(
          snapshot.docs.map((document) => [
            String(document.data().productId),
            Number(document.data().priceCents ?? 0),
          ]),
        ),
      ),
    onError,
  );
}
