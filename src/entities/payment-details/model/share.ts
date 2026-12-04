import { DEFAULT_MESSAGES, renderMessage } from "@/entities/messaging/model/templates";
import { formatCents } from "@/shared/lib/format";
import { formatCardNumber, formatClabe, type PaymentDetails } from "./schema";

type ShareDetails = Pick<
  PaymentDetails,
  "holder" | "bank" | "clabe" | "cardNumber" | "payLinkUrl" | "instructions"
>;

/** La variable `{datos}`: beneficiario, banco, CLABE, tarjeta, link, concepto e instrucciones. */
export function paymentDetailsBlock(details: ShareDetails, ticketCode: string): string {
  const lines: string[] = [];
  if (details.holder) lines.push(`Beneficiario: ${details.holder}`);
  if (details.bank) lines.push(`Banco: ${details.bank}`);
  if (details.clabe) lines.push(`CLABE: ${formatClabe(details.clabe)}`);
  if (details.cardNumber) lines.push(`Tarjeta: ${formatCardNumber(details.cardNumber)}`);
  if (details.payLinkUrl) lines.push(`Link de pago: ${details.payLinkUrl}`);
  lines.push(`Concepto: ${ticketCode}`);
  if (details.instructions) lines.push("", details.instructions);
  return lines.join("\n");
}

/**
 * Mensaje de "Compartir datos de pago" (D-17.6): folio, saldo, los datos y el enlace al
 * seguimiento, con el texto de la ubicación (Fase 20). Lo manda el punto por WhatsApp o lo copia.
 */
export function paymentShareText(input: {
  storeTitle: string;
  ticketCode: string;
  balanceCents: number;
  details: ShareDetails;
  trackingUrl: string | null;
  customerName?: string | null;
  template?: string;
}): string {
  return renderMessage(input.template ?? DEFAULT_MESSAGES.paymentDetails, {
    nombre: input.customerName ?? "",
    folio: input.ticketCode,
    monto: formatCents(input.balanceCents),
    datos: paymentDetailsBlock(input.details, input.ticketCode),
    enlace: input.trackingUrl ?? "",
    bodega: input.storeTitle,
  });
}
