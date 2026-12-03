import "server-only";
import { createHash } from "node:crypto";
import type { Firestore } from "firebase-admin/firestore";
import { InventoryError, text, type Data } from "@/entities/inventory/server";
import { REFUND_LOG_MAX } from "@/entities/sale/model/schema";
import { serverNow } from "@/shared/lib/server-clock";
import { intentPaymentSchema } from "../model/intent";
import {
  PaymentProviderError,
  type NormalizedPayment,
  type PaymentProvider,
} from "../model/provider";
import { loadFreshTokens } from "./accounts.server";
import type { ChargeTarget } from "./checkout.server";

/**
 * Reembolsar desde Runa (Fase 22, D-22.1 a D-22.3). El pago se busca en los intentos (el único lugar
 * que sabe cuánto se cobró y cuánto se ha devuelto de él); el abono negativo lo asienta
 * `applyPayment` con lo que conteste el proveedor, y aquí sólo queda el motivo.
 */

type ResolveProvider = (id: string) => PaymentProvider | null;

/** El intento al que llegó ese pago, entre los de este documento. */
async function findIntentForPayment(
  db: Firestore,
  workspaceId: string,
  reference: string,
  target: ChargeTarget,
): Promise<{ id: string; data: Data } | null> {
  const intents = db.collection("paymentIntents");
  const docIds = new Set([target.id]);
  // Una venta de cotización: el anticipo pudo cobrarse sobre la cotización.
  const fromQuotation = target.kind === "sale" && target.data.origin === "quotation";
  if (fromQuotation && text(target.data.originId)) docIds.add(String(target.data.originId));
  const queries = [
    intents.where("checkoutId", "==", reference).limit(5).get(),
    ...[...docIds].map((id) => intents.where("target.id", "==", id).limit(50).get()),
    ...(target.kind === "sale"
      ? [intents.where("orderSaleId", "==", target.id).limit(10).get()]
      : []),
  ];
  for (const snapshot of await Promise.all(queries)) {
    for (const doc of snapshot.docs) {
      const data = doc.data();
      const payments = data.payments as Data | undefined;
      if (data.workspaceId === workspaceId && payments?.[reference]) {
        return { id: doc.id, data };
      }
    }
  }
  return null;
}

export type ProviderRefund = {
  payment: NormalizedPayment;
  provider: PaymentProvider;
  amountCents: number;
};

export async function refundProviderPayment(
  db: Firestore,
  input: {
    workspaceId: string;
    target: ChargeTarget;
    reference: string;
    amountCents: number | null;
    resolveProvider: ResolveProvider;
  },
): Promise<ProviderRefund> {
  const { workspaceId, target, reference } = input;
  const intent = await findIntentForPayment(db, workspaceId, reference, target);
  if (!intent) throw new InventoryError(404, "Ese pago no es de un cobro de Mercado Pago de aquí");
  if (String(intent.data.locationId) !== target.locationId) {
    throw new InventoryError(409, "Ese pago se cobró con la cuenta de otra ubicación");
  }
  const parsed = intentPaymentSchema.safeParse((intent.data.payments as Data)[reference]);
  if (!parsed.success || !parsed.data.credited) {
    throw new InventoryError(409, "Ese pago todavía no está registrado como cobrado");
  }
  const record = parsed.data;
  const remaining = record.amountCents - record.refundedCents;
  if (remaining <= 0) throw new InventoryError(409, "Ese pago ya se reembolsó completo");
  const amountCents = input.amountCents ?? remaining;
  if (amountCents > remaining) {
    throw new InventoryError(400, "No puedes reembolsar más de lo que queda de ese pago", {
      remainingCents: remaining,
    });
  }
  const provider = input.resolveProvider(String(intent.data.provider));
  if (!provider?.refundPayment) {
    throw new PaymentProviderError("Ese proveedor no reembolsa desde aquí", 409);
  }
  const { tokens } = await loadFreshTokens(db, provider, {
    workspaceId,
    locationId: target.locationId,
  });
  const full = amountCents === remaining && record.refundedCents === 0;
  const idempotencyKey = createHash("sha256")
    .update(`refund:${workspaceId}:${reference}:${record.refundedCents}:${amountCents}`)
    .digest("hex")
    .slice(0, 48);
  const payment = await provider.refundPayment(tokens, reference, {
    amountCents: full ? null : amountCents,
    refundedCents: record.refundedCents,
    idempotencyKey,
  });
  return { payment, provider, amountCents };
}

/** El motivo, quién y cuánto (D-22.3): los últimos `REFUND_LOG_MAX` en el documento. */
export async function appendRefundLog(
  db: Firestore,
  target: ChargeTarget,
  entry: { amountCents: number; reference: string; reason: string; byName: string | null },
): Promise<void> {
  await db.runTransaction(async (transaction) => {
    const data = (await transaction.get(target.ref)).data();
    if (!data) return;
    const log = Array.isArray(data.refundLog) ? (data.refundLog as Data[]) : [];
    const next = [
      ...log,
      {
        at: serverNow(),
        amountCents: entry.amountCents,
        reference: entry.reference,
        reason: entry.reason,
        byName: entry.byName?.slice(0, 80) ?? null,
      },
    ].slice(-REFUND_LOG_MAX);
    transaction.update(target.ref, { refundLog: next, updatedAt: serverNow() });
  });
}
