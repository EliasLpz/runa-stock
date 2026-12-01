import { formatCents } from "@/shared/lib/format";
import { formatCardNumber, formatClabe, type PaymentDetails } from "./schema";

/**
 * Mensaje de "Compartir datos de pago" (D-17.6): folio, saldo, los datos y el enlace al
 * seguimiento. Lo manda el punto por WhatsApp o lo copia; no hay correo nuevo.
 */
export function paymentShareText(input: {
  storeTitle: string;
  ticketCode: string;
  balanceCents: number;
  details: Pick<
    PaymentDetails,
    "holder" | "bank" | "clabe" | "cardNumber" | "payLinkUrl" | "instructions"
  >;
  trackingUrl: string | null;
}): string {
  const { details } = input;
  const lines = [
    `Hola, te comparto cómo pagar tu pedido ${input.ticketCode} de ${input.storeTitle}.`,
    `Monto: ${formatCents(input.balanceCents)}`,
    "",
  ];
  if (details.holder) lines.push(`Beneficiario: ${details.holder}`);
  if (details.bank) lines.push(`Banco: ${details.bank}`);
  if (details.clabe) lines.push(`CLABE: ${formatClabe(details.clabe)}`);
  if (details.cardNumber) lines.push(`Tarjeta: ${formatCardNumber(details.cardNumber)}`);
  if (details.payLinkUrl) lines.push(`Link de pago: ${details.payLinkUrl}`);
  lines.push(`Concepto: ${input.ticketCode}`);
  if (details.instructions) lines.push("", details.instructions);
  if (input.trackingUrl) lines.push("", `Sigue tu pedido aquí: ${input.trackingUrl}`);
  return lines.join("\n");
}
