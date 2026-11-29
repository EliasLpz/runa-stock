import { saleBalanceCents, whatsAppNumber, type Sale } from "@/entities/sale";
import { formatCents } from "@/shared/lib/format";

/** Texto de la nota para mandarla por WhatsApp (sin correo, §4.6). */
export function saleNoteText(sale: Sale, business: string): string {
  const lines = [
    ...sale.lines.map(
      (line) =>
        `${line.qty} × ${line.productName}${line.serials.length ? ` (${line.serials.join(", ")})` : ""} · ${formatCents(line.qty * line.unitPriceCents)}`,
    ),
    ...sale.extraLines.map(
      (line) =>
        `${line.qty} × ${line.description} · ${formatCents(line.qty * line.unitPriceCents)}`,
    ),
    sale.discountCents > 0 ? `Descuento −${formatCents(sale.discountCents)}` : null,
  ];
  const balance = saleBalanceCents(sale);
  return [
    `Nota ${sale.folio} · ${business}`,
    ...lines,
    `Total ${formatCents(sale.totalCents)}`,
    balance > 0
      ? `Pagado ${formatCents(sale.paidCents)} · Por pagar ${formatCents(balance)}`
      : null,
    "¡Gracias por tu compra!",
  ]
    .filter((line): line is string => line !== null)
    .join("\n");
}

/** Enlace `wa.me` al teléfono del cliente (o para elegir contacto si no hay). */
export function saleWhatsAppHref(sale: Sale, business: string): string {
  const number = whatsAppNumber(sale.customerPhone);
  const text = encodeURIComponent(saleNoteText(sale, business));
  return number ? `https://wa.me/${number}?text=${text}` : `https://wa.me/?text=${text}`;
}
