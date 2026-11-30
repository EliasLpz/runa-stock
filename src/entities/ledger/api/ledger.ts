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
import {
  branchBalanceSchema,
  ledgerEntrySchema,
  type BranchBalance,
  type LedgerEntry,
} from "../model/schema";

function col(workspaceId: string, name: "branchLedger" | "branchBalances") {
  return collection(firestore, "workspaces", workspaceId, name);
}

export function parseLedgerEntry(id: string, data: DocumentData | undefined): LedgerEntry | null {
  if (!data) return null;
  const parsed = ledgerEntrySchema.safeParse({ ...data, id });
  return parsed.success ? parsed.data : null;
}

function parseBalance(id: string, data: DocumentData | undefined): BranchBalance | null {
  if (!data) return null;
  const parsed = branchBalanceSchema.safeParse({
    chargesCents: 0,
    paymentsCents: 0,
    adjustmentsCents: 0,
    updatedAt: null,
    ...data,
    branchId: id,
  });
  return parsed.success ? parsed.data : null;
}

/** Libro de un punto (o de todos, desde la principal), del más nuevo al más viejo. */
export function subscribeLedger(
  workspaceId: string,
  branchId: string | null,
  onChange: (entries: LedgerEntry[]) => void,
  onError: (error: Error) => void,
): () => void {
  const base = col(workspaceId, "branchLedger");
  return onSnapshot(
    branchId
      ? query(base, where("branchId", "==", branchId), orderBy("at", "desc"))
      : query(base, orderBy("at", "desc")),
    (snapshot) =>
      onChange(
        snapshot.docs
          .map((document) => parseLedgerEntry(document.id, document.data()))
          .filter((entry): entry is LedgerEntry => entry !== null),
      ),
    onError,
  );
}

/** Saldos de todos los puntos (principal). */
export function subscribeBalances(
  workspaceId: string,
  onChange: (balances: BranchBalance[]) => void,
  onError: (error: Error) => void,
): () => void {
  return onSnapshot(
    col(workspaceId, "branchBalances"),
    (snapshot) =>
      onChange(
        snapshot.docs
          .map((document) => parseBalance(document.id, document.data()))
          .filter((balance): balance is BranchBalance => balance !== null),
      ),
    onError,
  );
}

export function subscribeBalance(
  workspaceId: string,
  branchId: string,
  onChange: (balance: BranchBalance | null) => void,
  onError: (error: Error) => void,
): () => void {
  return onSnapshot(
    doc(col(workspaceId, "branchBalances"), branchId),
    (snapshot) => onChange(parseBalance(snapshot.id, snapshot.data())),
    onError,
  );
}
