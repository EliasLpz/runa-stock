import {
  DEFAULT_MESSAGES,
  renderMessage,
  type MessageValues,
} from "@/entities/messaging/model/templates";
import { CONDITION_LABELS } from "@/entities/inventory/model/schema";
import { discountLabel, type Quotation } from "@/entities/quotation/model/schema";
import { formatCents } from "@/shared/lib/format";
import { whatsAppHref } from "@/shared/lib/whatsapp";

function day(ms: number) {
  return new Date(ms).toLocaleDateString("es-MX", { dateStyle: "long" });
}

/** Las variables de la cotización (Fase 20, D-20.4). `link` es el enlace público, si ya lo hay. */
export function quotationMessageValues(
  quotation: Quotation,
  business: string,
  link: string | null,
): MessageValues {
  const detail = [
    ...quotation.lines.map(
      (line) =>
        `${line.qty} × ${line.description}${line.condition ? ` (${CONDITION_LABELS[line.condition].toLowerCase()})` : ""} · ${formatCents(line.qty * line.unitPriceCents)}`,
    ),
    quotation.discountCents > 0
      ? `${discountLabel(quotation)} −${formatCents(quotation.discountCents)}`
      : null,
  ].filter((line): line is string => line !== null);
  return {
    nombre: quotation.customerName ?? "",
    folio: quotation.folio,
    detalle: detail.join("\n"),
    total: formatCents(quotation.totalCents),
    vigencia: quotation.validUntil ? `Vigente hasta el ${day(quotation.validUntil)}` : "",
    enlace: link ?? "",
    bodega: business,
  };
}

/** Texto de la cotización para WhatsApp (sin correo, D-8.5) con el texto de la ubicación. */
export function quotationText(
  quotation: Quotation,
  business: string,
  options: { template?: string; link?: string | null } = {},
): string {
  return renderMessage(
    options.template ?? DEFAULT_MESSAGES.quotation,
    quotationMessageValues(quotation, business, options.link ?? null),
  );
}

export function quotationWhatsAppHref(
  quotation: Quotation,
  business: string,
  options: { template?: string; link?: string | null } = {},
): string {
  return whatsAppHref(quotation.customerPhone, quotationText(quotation, business, options));
}
