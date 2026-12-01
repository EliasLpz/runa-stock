import { z } from "zod";

/**
 * Entrega de la tienda por ubicación (Fase 18, bloque 18.4, §7 del análisis, D-P10):
 * `storefronts/{wid}__{loc}.fulfillment`, en su propia pestaña "Entrega" de Ajustes. Sirve con
 * cualquier forma de cobro (trato directo, datos de pago o en línea). La escribe sólo
 * `/api/storefront/fulfillment`; el costo del envío lo calcula siempre el servidor.
 *
 * El envío no es producto (D-P11): en la venta es una línea "Envío" (`kind: "shipping"`) y en
 * reportes un ingreso aparte, fuera de la utilidad por producto.
 */

export const SHIPPING_COST_MODES = ["fixed", "free_over", "separate"] as const;
export type ShippingCostMode = (typeof SHIPPING_COST_MODES)[number];

export const SHIPPING_COST_MODE_LABELS: Record<ShippingCostMode, string> = {
  fixed: "Costo fijo",
  free_over: "Fijo, gratis desde un monto",
  separate: "Se cobra aparte",
};

/** Tope de un costo de envío o del "gratis desde" ($100,000). */
export const MAX_SHIPPING_CENTS = 10_000_000;

const nullableText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .default(null)
    .transform((value) => (value ? value : null));

const cents = z.number().int().min(0).max(MAX_SHIPPING_CENTS);

export const fulfillmentSchema = z.object({
  pickup: z
    .object({ enabled: z.boolean().default(true), note: z.string().nullable().default(null) })
    .default({ enabled: true, note: null }),
  delivery: z
    .object({
      enabled: z.boolean().default(false),
      coverageNote: z.string().nullable().default(null),
      costMode: z.enum(SHIPPING_COST_MODES).default("fixed"),
      feeCents: z.number().int().nullable().default(null),
      freeOverCents: z.number().int().nullable().default(null),
      note: z.string().nullable().default(null),
    })
    .default({
      enabled: false,
      coverageNote: null,
      costMode: "fixed",
      feeCents: null,
      freeOverCents: null,
      note: null,
    }),
  updatedAt: z.number().nullable().default(null),
});
export type Fulfillment = z.infer<typeof fulfillmentSchema>;

/** Una tienda que nunca configuró la entrega: sólo "pasa por él", como antes de la Fase 18. */
export const DEFAULT_FULFILLMENT: Fulfillment = fulfillmentSchema.parse({});

/** Lo que manda la pestaña Entrega. */
export const fulfillmentInputSchema = z
  .object({
    locationId: z.string().min(1).max(128),
    pickup: z.object({ enabled: z.boolean(), note: nullableText(200) }),
    delivery: z.object({
      enabled: z.boolean(),
      coverageNote: nullableText(200),
      costMode: z.enum(SHIPPING_COST_MODES),
      feeCents: cents.nullable().default(null),
      freeOverCents: cents.nullable().default(null),
      note: nullableText(200),
    }),
  })
  .superRefine((value, ctx) => {
    if (!value.pickup.enabled && !value.delivery.enabled) {
      ctx.addIssue({
        code: "custom",
        path: ["pickup", "enabled"],
        message: "Deja al menos una forma de entrega",
      });
    }
    if (!value.delivery.enabled) return;
    const { costMode, feeCents, freeOverCents } = value.delivery;
    if (costMode !== "separate" && feeCents === null) {
      ctx.addIssue({
        code: "custom",
        path: ["delivery", "feeCents"],
        message: "Escribe el costo del envío",
      });
    }
    if (costMode === "free_over" && (freeOverCents === null || freeOverCents <= 0)) {
      ctx.addIssue({
        code: "custom",
        path: ["delivery", "freeOverCents"],
        message: "Escribe desde cuánto es gratis",
      });
    }
  });
export type FulfillmentInput = z.infer<typeof fulfillmentInputSchema>;

/** Lee lo guardado (o nada) como la entrega de la tienda; lo ilegible vale como la de arranque. */
export function parseFulfillment(value: unknown): Fulfillment {
  const parsed = fulfillmentSchema.safeParse(value ?? {});
  return parsed.success ? parsed.data : DEFAULT_FULFILLMENT;
}

/**
 * Costo del envío para un pedido de `subtotalCents` (sólo productos). `null` = se cobra aparte
 * (el punto lo arregla con el cliente). Lo usan la tienda para enseñarlo y el servidor para
 * cobrarlo: el del cliente nunca se respeta.
 */
export function shippingFeeCents(
  delivery: Pick<Fulfillment["delivery"], "costMode" | "feeCents" | "freeOverCents">,
  subtotalCents: number,
): number | null {
  if (delivery.costMode === "separate") return null;
  const fee = Math.max(0, delivery.feeCents ?? 0);
  if (
    delivery.costMode === "free_over" &&
    delivery.freeOverCents !== null &&
    subtotalCents >= delivery.freeOverCents
  ) {
    return 0;
  }
  return fee;
}

// ------------------------------------------------------------------------------ en el ticket

export const FULFILLMENT_METHODS = ["pickup", "delivery"] as const;
export type FulfillmentMethod = (typeof FULFILLMENT_METHODS)[number];

export const FULFILLMENT_METHOD_LABELS: Record<FulfillmentMethod, string> = {
  pickup: "Recoger",
  delivery: "Envío",
};

/** Lo que captura el cliente si elige envío (§7). Dato personal: aviso de privacidad. */
export const deliveryAddressSchema = z.object({
  recipient: z.string().trim().min(2, "¿Quién recibe?").max(80),
  phone: z
    .string()
    .trim()
    .regex(/^[\d\s()+-]{7,20}$/, "Escribe un teléfono válido"),
  street: z.string().trim().min(3, "Calle y número").max(120),
  neighborhood: z.string().trim().min(2, "Escribe la colonia").max(80),
  postalCode: z
    .string()
    .trim()
    .regex(/^\d{5}$/, "El código postal lleva 5 dígitos"),
  city: z.string().trim().min(2, "Escribe la ciudad o municipio").max(80),
  state: z.string().trim().min(2, "Escribe el estado").max(60),
  references: nullableText(200),
});
export type DeliveryAddress = z.infer<typeof deliveryAddressSchema>;

/** "Calle 1 · Col. Centro · 64000 Monterrey, Nuevo León". */
export function formatAddress(address: DeliveryAddress): string {
  return [
    address.street,
    `Col. ${address.neighborhood}`,
    `${address.postalCode} ${address.city}, ${address.state}`,
  ].join(" · ");
}

/**
 * Entrega de un ticket (la escribe sólo el servidor al levantar el pedido). `feeCents` es el
 * envío que se le enseñó (y, al pedir, se cobró); `null` = se arregla aparte o recoge.
 */
export const ticketFulfillmentSchema = z.object({
  method: z.enum(FULFILLMENT_METHODS),
  address: deliveryAddressSchema.nullable().default(null),
  feeCents: z.number().int().nullable().default(null),
  costMode: z.enum(SHIPPING_COST_MODES).nullable().default(null),
});
export type TicketFulfillment = z.infer<typeof ticketFulfillmentSchema>;

/** Lo que el cliente elige en el carrito. */
export const fulfillmentChoiceSchema = z.discriminatedUnion("method", [
  z.object({ method: z.literal("pickup") }),
  z.object({ method: z.literal("delivery"), address: deliveryAddressSchema }),
]);
export type FulfillmentChoice = z.infer<typeof fulfillmentChoiceSchema>;

/** Paquetería y guía que el equipo anota en un envío (opcional). */
export const SHIPPING_TRACKING_MAX = 120;
