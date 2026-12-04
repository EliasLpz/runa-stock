import {
  DEFAULT_MESSAGES,
  renderMessage,
  type MessageValues,
} from "@/entities/messaging/model/templates";
import { saleBalanceCents, type Sale } from "@/entities/sale";
import { formatCents } from "@/shared/lib/format";
import { whatsAppHref } from "@/shared/lib/whatsapp";

/** Las variables de la nota (Fase 20, D-20.4). `link` es el enlace público, si ya lo hay. */
export function saleMessageValues(
  sale: Sale,
  business: string,
  link: string | null,
): MessageValues {
  const detail = [
    ...sale.lines.map(
      (line) =>
        `${line.qty} × ${line.productName}${line.serials.length ? ` (${line.serials.join(", ")})` : ""} · ${formatCents(line.qty * line.unitPriceCents)}`,
    ),
    ...sale.extraLines.map(
      (line) =>
        `${line.qty} × ${line.description} · ${formatCents(line.qty * line.unitPriceCents)}`,
    ),
    sale.discountCents > 0 ? `Descuento −${formatCents(sale.discountCents)}` : null,
  ].filter((line): line is string => line !== null);
  const balance = saleBalanceCents(sale);
  return {
    nombre: sale.customerName ?? "",
    folio: sale.folio,
    detalle: detail.join("\n"),
    total: formatCents(sale.totalCents),
    pagos:
      balance > 0
        ? `Pagado ${formatCents(sale.paidCents)} · Por pagar ${formatCents(balance)}`
        : "",
    saldo: formatCents(balance),
    enlace: link ?? "",
    bodega: business,
  };
}

/** Texto de la nota para mandarla por WhatsApp (sin correo, §4.6) con el texto de la ubicación. */
export function saleNoteText(
  sale: Sale,
  business: string,
  options: { template?: string; link?: string | null } = {},
): string {
  return renderMessage(
    options.template ?? DEFAULT_MESSAGES.sale,
    saleMessageValues(sale, business, options.link ?? null),
  );
}

/** Enlace `wa.me` al teléfono del cliente (o para elegir contacto si no hay). */
export function saleWhatsAppHref(
  sale: Sale,
  business: string,
  options: { template?: string; link?: string | null } = {},
): string {
  return whatsAppHref(sale.customerPhone, saleNoteText(sale, business, options));
}
