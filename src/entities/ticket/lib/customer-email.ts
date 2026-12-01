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
  /** Fase 18.4: envío a domicilio (con su costo; `null` = se arregla aparte). */
  delivery?: { feeCents: number | null } | null;
  /** Fase 18.5: cobrado al pedir (pagado o esperando su OXXO). */
  online?: "paid" | "awaiting" | null;
};

export function ticketCustomerEmail(input: TicketEmailInput): RenderedEmail & { subject: string } {
  const code = ticketCode(input.ticketId);
  const first = input.customerName.trim().split(/\s+/)[0] || input.customerName;
  const ask = input.whatsapp
    ? `Si tienes una duda, contesta este correo o escribe al WhatsApp ${input.whatsapp}.`
    : "Si tienes una duda, contesta este correo.";
  const rows = [
    ...input.lines.map((line) => ({
      label: `${line.qty} × ${ticketLineName(line)}`,
      value: line.priceCents === null ? "—" : formatCents(line.qty * line.priceCents),
    })),
    ...(input.delivery
      ? [
          {
            label: "Envío",
            value:
              input.delivery.feeCents === null
                ? "Aparte"
                : input.delivery.feeCents === 0
                  ? "Gratis"
                  : formatCents(input.delivery.feeCents),
          },
        ]
      : []),
  ];
  const totalLabel = input.online === "paid" ? "Total pagado" : "Total aproximado";

  if (input.kind === "ready") {
    return {
      subject: `Tu pedido ${code} está listo · ${input.storeTitle}`,
      ...renderEmail({
        preheader: input.delivery
          ? `Tu pedido ${code} va en camino.`
          : `Ya puedes pasar por tu pedido ${code}.`,
        title: input.delivery ? "Tu pedido va en camino" : "Tu pedido está listo",
        paragraphs: [
          input.delivery
            ? `Hola ${first}, tu pedido ${code} en ${input.storeTitle} ya va en camino a tu domicilio.`
            : `Hola ${first}, tu pedido ${code} en ${input.storeTitle} ya está listo. Ya puedes pasar por él.`,
        ],
        rows,
        total: { label: totalLabel, value: formatCents(input.totalCents) },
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
          input.online === "paid"
            ? `Hola ${first}, tu pedido ${code} en ${input.storeTitle} se canceló. La tienda te regresa tu pago desde su cuenta de Mercado Pago.`
            : `Hola ${first}, tu pedido ${code} en ${input.storeTitle} se canceló. No se te cobró nada.`,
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
      preheader:
        input.online === "paid"
          ? `Tu pedido ${code} quedó pagado.`
          : input.online === "awaiting"
            ? `Tu pedido ${code} espera tu pago en OXXO.`
            : `Tu pedido ${code} quedó registrado. Te confirmamos por WhatsApp.`,
      title: `Recibimos tu pedido ${code}`,
      paragraphs: [
        `Hola ${first}, ${input.storeTitle} recibió tu pedido. Aquí está lo que pediste para que lo tengas a la mano.`,
      ],
      rows,
      total: { label: totalLabel, value: formatCents(input.totalCents) },
      after: [
        ...(input.note ? [`Tu nota: “${input.note}”`] : []),
        input.online === "paid"
          ? `Tu pago se acreditó en Mercado Pago y llegó directo a ${input.storeTitle}. En el enlace ves cómo va tu pedido y puedes bajar su PDF.`
          : input.online === "awaiting"
            ? "Tu pedido espera tu pago en OXXO o efectivo. Si la ficha vence sin pagarse, el pedido se cancela solo. En el enlace ves cómo va."
            : "No se cobra aquí: la tienda te confirma disponibilidad y precio final. En el enlace ves cómo va tu pedido y puedes bajar su PDF.",
        ask,
      ],
      cta: { label: "Ver mi pedido", url: input.trackingUrl },
      brand: input.brand,
    }),
  };
}
