import "server-only";
import { randomUUID } from "node:crypto";
import type { Firestore, Transaction } from "firebase-admin/firestore";
import type { LedgerEntryType, LedgerRefType } from "./model/schema";

/** Punto de entrada **sólo de servidor** de la cuenta corriente (FIX-2018). */
export { ledgerEffect } from "./model/schema";

export type LedgerEntryInput = {
  branchId: string;
  type: LedgerEntryType;
  amountCents: number;
  refType: LedgerRefType;
  refId: string | null;
  note: string | null;
  actorUid: string;
  actorName: string | null;
};

/**
 * Escribe un asiento de `branchLedger` dentro de la transacción de quien lo origina (asignación,
 * devolución, venta, pago). D-6.7: la Fase 6 ya carga; la Fase 9 abre la lectura y los pagos.
 * Devuelve el id del asiento. Un asiento en $0 no se escribe (`null`).
 */
export function postLedgerEntry(
  db: Firestore,
  transaction: Transaction,
  workspaceId: string,
  entry: LedgerEntryInput,
  now: number,
): string | null {
  if (!Number.isInteger(entry.amountCents)) {
    throw new Error("postLedgerEntry: el monto debe ser un entero en centavos");
  }
  if (entry.amountCents === 0) return null;
  if (entry.type !== "adjustment" && entry.amountCents < 0) {
    throw new Error("postLedgerEntry: cargos y pagos van en positivo; lo negativo es un ajuste");
  }
  const ref = db
    .collection("workspaces")
    .doc(workspaceId)
    .collection("branchLedger")
    .doc(randomUUID().replace(/-/g, "").slice(0, 20));
  transaction.set(ref, { ...entry, at: now });
  return ref.id;
}
