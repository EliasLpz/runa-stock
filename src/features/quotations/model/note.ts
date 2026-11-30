import { CONDITION_LABELS } from "@/entities/inventory/model/schema";
import { discountLabel, type Quotation } from "@/entities/quotation/model/schema";
import { whatsAppNumber } from "@/entities/sale/model/schema";
import { formatCents } from "@/shared/lib/format";

function day(ms: number) {
  return new Date(ms).toLocaleDateString("es-MX", { dateStyle: "long" });
}

/** Texto de la cotización para WhatsApp (sin correo, D-8.5); el PDF se manda aparte. */
export function quotationText(quotation: Quotation, business: string): string {
  return [
    `Cotización ${quotation.folio} · ${business}`,
    ...quotation.lines.map(
      (line) =>
        `${line.qty} × ${line.description}${line.condition ? ` (${CONDITION_LABELS[line.condition].toLowerCase()})` : ""} · ${formatCents(line.qty * line.unitPriceCents)}`,
    ),
    quotation.discountCents > 0
      ? `${discountLabel(quotation)} −${formatCents(quotation.discountCents)}`
      : null,
    `Total ${formatCents(quotation.totalCents)}`,
    quotation.validUntil ? `Vigente hasta el ${day(quotation.validUntil)}` : null,
  ]
    .filter((line): line is string => line !== null)
    .join("\n");
}

export function quotationWhatsAppHref(quotation: Quotation, business: string): string {
  const number = whatsAppNumber(quotation.customerPhone);
  const text = encodeURIComponent(quotationText(quotation, business));
  return number ? `https://wa.me/${number}?text=${text}` : `https://wa.me/?text=${text}`;
}
