import { z } from "zod";
import { CONDITION_LABELS } from "@/entities/inventory/model/schema";
import { ticketFulfillmentSchema } from "@/entities/storefront/model/fulfillment";
import { shareLogSchema } from "@/entities/shared-doc/model/schema";

/**
 * Tickets de la tienda (§7, D-12.2, D-12.3): el cliente lo levanta sin cuenta (reglas validan el
 * alta) y el equipo lo mueve en el tablero. El ticket sólo lleva el estado: quien descuenta es su
 * venta, directa o al aprobar su cotización (un solo camino). Entregado exige la venta y cancelado
 * no la admite; los dos son terminales (también en reglas).
 */
export const TICKET_STATUSES = ["new", "in_progress", "ready", "delivered", "cancelled"] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const TICKET_STATUS_LABELS: Record<TicketStatus, string> = {
  new: "Nuevo",
  in_progress: "Preparando",
  ready: "Listo para entregar",
  delivered: "Entregado",
  cancelled: "Cancelado",
};

/** Lo que ve el cliente en el seguimiento. */
export const TICKET_PUBLIC_LABELS: Record<TicketStatus, string> = {
  new: "Recibimos tu pedido",
  in_progress: "Lo estamos preparando",
  ready: "Listo: pasa por él",
  delivered: "Entregado",
  cancelled: "Cancelado",
};

export const TERMINAL_TICKET_STATUSES: TicketStatus[] = ["delivered", "cancelled"];

export const MAX_TICKET_LINES = 30;

/** Las calidades que una tienda puede ofrecer (lo que está en reparación nunca). */
const TICKET_LINE_CONDITIONS = ["new", "good", "detail", "repairable", "scrap", "parts"] as const;

export const ticketLineSchema = z.object({
  productId: z.string(),
  name: z.string(),
  qty: z.number().int(),
  /** Precio de vitrina al pedir (orientativo: la venta se cobra aparte). */
  priceCents: z.number().int().nullable(),
  /** La calidad que se pidió (Ajustes 9); `null` en los de antes, que eran por producto. */
  condition: z.enum(TICKET_LINE_CONDITIONS).nullable().default(null),
});
export type TicketLine = z.infer<typeof ticketLineSchema>;

/** "Mouse · Para piezas": la calidad sólo se dice cuando no es la buena. */
export function ticketLineName(line: Pick<TicketLine, "name" | "condition">): string {
  return line.condition && line.condition !== "good"
    ? `${line.name} · ${CONDITION_LABELS[line.condition]}`
    : line.name;
}

/** Llave de una línea (el mismo producto puede venir en dos calidades). */
export function ticketLineKey(line: Pick<TicketLine, "productId" | "condition">): string {
  return `${line.productId}__${line.condition ?? "good"}`;
}

export const ticketSchema = z.object({
  id: z.string(),
  storefrontId: z.string(),
  locationId: z.string(),
  status: z.enum(TICKET_STATUSES),
  customerName: z.string(),
  customerPhone: z.string(),
  /** Opcional (fase 2): si lo deja, le llega el registro de su pedido por correo. */
  customerEmail: z.string().nullable().optional(),
  note: z.string().nullable(),
  lines: z.array(ticketLineSchema),
  totalCents: z.number().int(),
  createdAt: z.number(),
  updatedAt: z.number().nullable().optional(),
  updatedByName: z.string().nullable().optional(),
  staffNote: z.string().nullable().optional(),
  saleId: z.string().nullable().optional(),
  quotationId: z.string().nullable().optional(),
  /** Cobro en línea (Fase 18): lo escribe sólo el servidor al confirmarse un pago. */
  payment: z
    .object({
      status: z.enum(["pending", "partial", "paid", "refunded"]),
      intentId: z.string().nullable().default(null),
      method: z.string().nullable().default(null),
      updatedAt: z.number().nullable().default(null),
    })
    .nullable()
    .optional()
    .catch(null),
  /**
   * Entrega que eligió el cliente (Fase 18.4): recoger o envío con dirección y costo. La escribe
   * sólo el servidor (`/api/storefront/order`); sin ella, recoger como siempre.
   */
  fulfillment: ticketFulfillmentSchema.nullable().default(null).catch(null),
  /** "Paquetería y guía" de un envío: la anota el equipo (opcional). */
  shippingTracking: z.string().nullable().default(null).catch(null),
  /**
   * Pedido cobrado al pedir (Fase 18.5): el intento de pago que lo levantó. Mientras su pago esté
   * pendiente (OXXO) el equipo no lo vende ni lo cotiza: lo hace el servidor al aprobarse.
   */
  orderIntentId: z.string().nullable().default(null).catch(null),
  /** Fase 20: los últimos mensajes de WhatsApp que el equipo le abrió al cliente. */
  shareLog: shareLogSchema,
  /** Fase 20 (D-20.9): aceptó avisos de su pedido por WhatsApp. Hoy no dispara nada. */
  whatsappOptIn: z.boolean().default(false).catch(false),
});
export type Ticket = z.infer<typeof ticketSchema>;

/** Lo que ve el cliente: con envío, "listo" es "en camino" (§7, sin estado nuevo). */
export function ticketPublicLabel(ticket: Pick<Ticket, "status" | "fulfillment">): string {
  if (ticket.status === "ready" && ticket.fulfillment?.method === "delivery") return "En camino";
  return TICKET_PUBLIC_LABELS[ticket.status];
}

/** Pedido cobrado al pedir que aún espera su pago (OXXO): nadie lo toca hasta que se apruebe. */
export function isAwaitingOrderPayment(
  ticket: Pick<Ticket, "orderIntentId" | "saleId" | "payment" | "status">,
): boolean {
  return (
    ticket.orderIntentId !== null &&
    !ticket.saleId &&
    ticket.status !== "cancelled" &&
    ticket.payment?.status === "pending"
  );
}

/** Lo que captura el cliente en la tienda. */
export const ticketInputSchema = z.object({
  customerName: z.string().trim().min(2, "Escribe tu nombre").max(80),
  customerPhone: z
    .string()
    .trim()
    .regex(/^[\d\s()+-]{7,20}$/, "Escribe un teléfono válido"),
  /** Opcional (fase 2): vacío = sin correo. */
  customerEmail: z
    .string()
    .trim()
    .toLowerCase()
    .max(120, "Máximo 120 caracteres")
    .refine((value) => value === "" || z.string().email().safeParse(value).success, {
      message: "Escribe un correo válido o déjalo vacío",
    })
    .transform((value) => (value ? value : null))
    .optional()
    .transform((value) => value ?? null),
  note: z
    .string()
    .trim()
    .max(500)
    .transform((value) => (value ? value : null)),
  /** Fase 20 (D-20.9): casilla sin marcar por omisión; hoy sólo se guarda. */
  whatsappOptIn: z.boolean().default(false).catch(false),
  /**
   * Fase 25 (D-25.3): "Quiero recibir promociones por correo", sin marcar por omisión. Sólo cuenta
   * con correo; el servidor lo guarda en el cliente de esa ubicación, no en el ticket.
   */
  marketingOptIn: z.boolean().default(false).catch(false),
});
export type TicketInput = z.infer<typeof ticketInputSchema>;

/** Folio corto para hablar del ticket (sale del id, no hay contador en el alta anónima). */
export function ticketCode(id: string): string {
  return `T-${id.slice(0, 6).toUpperCase()}`;
}

export function ticketTotalCents(lines: Array<Pick<TicketLine, "qty" | "priceCents">>): number {
  return lines.reduce((sum, line) => sum + line.qty * (line.priceCents ?? 0), 0);
}

/** A dónde puede pasar un ticket (los terminales no se mueven). */
export function canMoveTicket(from: TicketStatus, to: TicketStatus): boolean {
  return from !== to && !TERMINAL_TICKET_STATUSES.includes(from);
}

/**
 * Cómo se entrega un ticket: ya con su venta, sólo se cierra; con cotización, se aprueba y se
 * entrega en un paso; sin nada ligado, se vende ahí mismo. Nunca se entrega sin venta.
 */
export function ticketDeliverPath(
  ticket: Pick<Ticket, "saleId" | "quotationId">,
): "close" | "approve" | "sell" {
  if (ticket.saleId) return "close";
  return ticket.quotationId ? "approve" : "sell";
}

/**
 * Cómo se cancela: con venta no se puede (primero se cancela la venta); con cotización, por el
 * servidor, que la rechaza junto con el ticket; sin nada ligado, desde el tablero.
 */
export function ticketCancelPath(
  ticket: Pick<Ticket, "saleId" | "quotationId">,
): "blocked" | "server" | "direct" {
  if (ticket.saleId) return "blocked";
  return ticket.quotationId ? "server" : "direct";
}
