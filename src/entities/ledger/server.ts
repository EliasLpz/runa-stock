import "server-only";
import { randomUUID } from "node:crypto";
import { InventoryError } from "@/entities/inventory/model/errors";
import { FieldValue, type Firestore, type Transaction } from "firebase-admin/firestore";
import {
  ledgerEffect,
  type LedgerEntryType,
  type LedgerPaymentMethod,
  type LedgerRefType,
} from "./model/schema";
import { serverNow } from "@/shared/lib/server-clock";

/** Punto de entrada **sólo de servidor** de la cuenta corriente (FIX-2018). */
export { ledgerEffect } from "./model/schema";

export type LedgerEntryInput = {
  branchId: string;
  type: LedgerEntryType;
  amountCents: number;
  refType: LedgerRefType;
  refId: string | null;
  note: string | null;
  method?: LedgerPaymentMethod | null;
  actorUid: string;
  actorName: string | null;
};

/**
 * Escribe un asiento de `branchLedger` dentro de la transacción de quien lo origina (asignación,
 * devolución, venta, pago) y mueve el saldo denormalizado `branchBalances/{branchId}` (D-9.2) con
 * `increment`, sin lecturas: se puede llamar en la fase de escritura. Devuelve el id del asiento.
 * Un asiento en $0 no se escribe (`null`).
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
  const root = db.collection("workspaces").doc(workspaceId);
  const ref = root.collection("branchLedger").doc(randomUUID().replace(/-/g, "").slice(0, 20));
  transaction.set(ref, { ...entry, method: entry.method ?? null, at: now });
  const field =
    entry.type === "charge"
      ? "chargesCents"
      : entry.type === "payment"
        ? "paymentsCents"
        : "adjustmentsCents";
  transaction.set(
    root.collection("branchBalances").doc(entry.branchId),
    {
      branchId: entry.branchId,
      balanceCents: FieldValue.increment(ledgerEffect(entry)),
      [field]: FieldValue.increment(entry.amountCents),
      updatedAt: now,
    },
    { merge: true },
  );
  return ref.id;
}

async function loadBranchName(db: Firestore, transaction: Transaction, wid: string, id: string) {
  const snapshot = await transaction.get(
    db.collection("workspaces").doc(wid).collection("branches").doc(id),
  );
  const data = snapshot.data();
  if (!snapshot.exists || !data) throw new InventoryError(404, "El punto no existe");
  return typeof data.name === "string" ? data.name : "Punto";
}

/** Abono del punto a la bodega (D-9.3: sólo el admin de la principal lo asienta). */
export async function recordBranchPayment(
  db: Firestore,
  input: {
    workspaceId: string;
    branchId: string;
    amountCents: number;
    method: LedgerPaymentMethod;
    note: string | null;
    actorUid: string;
    actorName: string | null;
  },
): Promise<{ entryId: string }> {
  return db.runTransaction(async (transaction) => {
    await loadBranchName(db, transaction, input.workspaceId, input.branchId);
    const entryId = postLedgerEntry(
      db,
      transaction,
      input.workspaceId,
      {
        branchId: input.branchId,
        type: "payment",
        amountCents: input.amountCents,
        refType: "manual",
        refId: null,
        note: input.note,
        method: input.method,
        actorUid: input.actorUid,
        actorName: input.actorName,
      },
      serverNow(),
    );
    return { entryId: entryId ?? "" };
  });
}

/** Ajuste con motivo (corrección del libro, D-9.1): positivo carga, negativo abona. */
export async function recordBranchAdjustment(
  db: Firestore,
  input: {
    workspaceId: string;
    branchId: string;
    amountCents: number;
    reason: string;
    actorUid: string;
    actorName: string | null;
  },
): Promise<{ entryId: string }> {
  if (input.amountCents === 0) throw new InventoryError(400, "El ajuste no puede ser $0");
  return db.runTransaction(async (transaction) => {
    await loadBranchName(db, transaction, input.workspaceId, input.branchId);
    const entryId = postLedgerEntry(
      db,
      transaction,
      input.workspaceId,
      {
        branchId: input.branchId,
        type: "adjustment",
        amountCents: input.amountCents,
        refType: "manual",
        refId: null,
        note: input.reason,
        actorUid: input.actorUid,
        actorName: input.actorName,
      },
      serverNow(),
    );
    return { entryId: entryId ?? "" };
  });
}
