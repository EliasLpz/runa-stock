import { renderEmail, type EmailBrand, type RenderedEmail } from "@/shared/api/email/layout";
import { formatCents } from "@/shared/lib/format";
import { ticketCode, ticketLineName, type TicketLine } from "../model/schema";

/**
 * Correos al cliente de la tienda (fase 2, F2-7). Sólo si dejó su correo al pedir. Elias eligió
 * (30-nov-2026) tres momentos: al pedir (el registro del pedido), cuando está listo y si se cancela.
 * Preparando y entregado no mandan nada.
 */
export const TICKET_EMAIL_KINDS = ["received", "ready", "cancelled"] as const;
export type TicketEmailKind = (typeof TICKET_EMAIL_KINDS)[number];

export type TicketEmailInput = {
  kind: TicketEmailKind;
  ticketId: string;
  storeTitle: string;
  customerName: string;
  lines: Array<Pick<TicketLine, "name" | "condition" | "qty" | "priceCents">>;
  totalCents: number;
  note: string | null;
  trackingUrl: string;
  /** WhatsApp de la tienda, si tiene: el cliente sabe por dónde preguntar. */
  whatsapp: string | null;
  /** Marca de la bodega (logo y color); el nombre es el de la tienda. */
  brand?: EmailBrand;
};

export function ticketCustomerEmail(input: TicketEmailInput): RenderedEmail & { subject: string } {
  const code = ticketCode(input.ticketId);
  const first = input.customerName.trim().split(/\s+/)[0] || input.customerName;
  const ask = input.whatsapp
    ? `Si tienes una duda, contesta este correo o escribe al WhatsApp ${input.whatsapp}.`
    : "Si tienes una duda, contesta este correo.";
  const rows = input.lines.map((line) => ({
    label: `${line.qty} × ${ticketLineName(line)}`,
    value: line.priceCents === null ? "—" : formatCents(line.qty * line.priceCents),
  }));

  if (input.kind === "ready") {
    return {
      subject: `Tu pedido ${code} está listo · ${input.storeTitle}`,
      ...renderEmail({
        preheader: `Ya puedes pasar por tu pedido ${code}.`,
        title: "Tu pedido está listo",
        paragraphs: [
          `Hola ${first}, tu pedido ${code} en ${input.storeTitle} ya está listo. Ya puedes pasar por él.`,
        ],
        rows,
        total: { label: "Total aproximado", value: formatCents(input.totalCents) },
        after: [ask],
        cta: { label: "Ver mi pedido", url: input.trackingUrl },
        brand: input.brand,
      }),
    };
  }

  if (input.kind === "cancelled") {
    return {
      subject: `Tu pedido ${code} se canceló · ${input.storeTitle}`,
      ...renderEmail({
        preheader: `${input.storeTitle} canceló tu pedido ${code}.`,
        title: "Tu pedido se canceló",
        paragraphs: [
          `Hola ${first}, tu pedido ${code} en ${input.storeTitle} se canceló. No se te cobró nada.`,
          ask,
        ],
        cta: { label: "Ver mi pedido", url: input.trackingUrl },
        brand: input.brand,
      }),
    };
  }

  return {
    subject: `Recibimos tu pedido ${code} · ${input.storeTitle}`,
    ...renderEmail({
      preheader: `Tu pedido ${code} quedó registrado. Te confirmamos por WhatsApp.`,
      title: `Recibimos tu pedido ${code}`,
      paragraphs: [
        `Hola ${first}, ${input.storeTitle} recibió tu pedido. Aquí está lo que pediste para que lo tengas a la mano.`,
      ],
      rows,
      total: { label: "Total aproximado", value: formatCents(input.totalCents) },
      after: [
        ...(input.note ? [`Tu nota: “${input.note}”`] : []),
        "No se cobra aquí: la tienda te confirma disponibilidad y precio final. En el enlace ves cómo va tu pedido y puedes bajar su PDF.",
        ask,
      ],
      cta: { label: "Ver mi pedido", url: input.trackingUrl },
      brand: input.brand,
    }),
  };
}
