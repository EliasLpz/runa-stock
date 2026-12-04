import { z } from "zod";
import { ticketFulfillmentSchema } from "@/entities/storefront/model/fulfillment";

/**
 * Cobro al pedir (Fase 18.5, §6.4): lo que el cliente pidió se guarda en el intento (`orderDraft`)
 * y **nada más se crea** hasta que el proveedor aprueba el pago (o lo deja pendiente con OXXO).
 * Precios y envío son los del servidor al momento del pedido: si cambian mientras paga, se
 * respeta lo que se le enseñó.
 */

/** Lo que dura el enlace de un pedido con tarjeta o saldo. */
export const ORDER_TTL_MS = 30 * 60 * 1000;
/** Con OXXO y efectivo (D-P9): la ficha dura hasta 3 días. */
export const ORDER_DELAYED_TTL_MS = 3 * 24 * 60 * 60 * 1000;

/** Quien "vende" un pedido cobrado al pedir (en reportes se distingue del mostrador, §6.4). */
export const ONLINE_STORE_SELLER = { uid: "online-store", name: "Tienda en línea" } as const;

export const orderLineSchema = z.object({
  productId: z.string(),
  name: z.string(),
  qty: z.number().int().positive(),
  priceCents: z.number().int().min(0),
  condition: z.enum(["new", "good", "detail", "repairable", "scrap", "parts"]),
});
export type OrderLine = z.infer<typeof orderLineSchema>;

export const orderDraftSchema = z.object({
  /** El id del ticket que se levanta al pagarse: el seguimiento existe desde que paga. */
  ticketId: z.string(),
  customerName: z.string(),
  customerPhone: z.string(),
  customerEmail: z.string().nullable().default(null),
  note: z.string().nullable().default(null),
  /** Fase 20 (D-20.9): aceptó avisos por WhatsApp. */
  whatsappOptIn: z.boolean().default(false),
  lines: z.array(orderLineSchema).min(1),
  subtotalCents: z.number().int().min(0),
  fulfillment: ticketFulfillmentSchema,
  totalCents: z.number().int().positive(),
  acceptDelayed: z.boolean().default(false),
});
export type OrderDraft = z.infer<typeof orderDraftSchema>;

export function parseOrderDraft(value: unknown): OrderDraft | null {
  const parsed = orderDraftSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/**
 * Qué se le cobra en línea: productos más el envío cuando tiene costo. "Se cobra aparte" deja el
 * envío fuera del cobro (el punto lo arregla después).
 */
export function orderChargeCents(subtotalCents: number, feeCents: number | null): number {
  return subtotalCents + Math.max(0, feeCents ?? 0);
}
