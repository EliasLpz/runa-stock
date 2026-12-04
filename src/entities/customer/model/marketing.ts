import { z } from "zod";

/**
 * Consentimiento de promociones por correo de un cliente en una ubicación (Fase 25, D-25.3). Vive en
 * `customerLinks/{id}.marketing` y lo escribe sólo el servidor: la tienda (el cliente marca la
 * casilla), el equipo (cuando el cliente se lo pidió), la página de baja y los rebotes.
 */
export const MARKETING_SOURCES = ["store", "team"] as const;
export type MarketingSource = (typeof MARKETING_SOURCES)[number];

export const MARKETING_OPT_OUT_REASONS = ["link", "team", "bounce", "complaint"] as const;
export type MarketingOptOutReason = (typeof MARKETING_OPT_OUT_REASONS)[number];

export const customerMarketingSchema = z.object({
  optIn: z.boolean(),
  /** El correo al que dio permiso (puede no ser el de su ficha). */
  email: z.string().nullable().default(null),
  at: z.number().nullable().default(null),
  source: z.enum(MARKETING_SOURCES).nullable().default(null).catch(null),
  optOutAt: z.number().nullable().default(null),
  optOutReason: z.enum(MARKETING_OPT_OUT_REASONS).nullable().default(null).catch(null),
  /** Ficha de baja (`marketingUnsubscribes/{token}`), la misma en todos sus correos. */
  token: z.string().nullable().default(null),
});
export type CustomerMarketing = z.infer<typeof customerMarketingSchema>;

export function parseCustomerMarketing(value: unknown): CustomerMarketing | null {
  if (!value || typeof value !== "object") return null;
  const parsed = customerMarketingSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export type MarketingStatus = "subscribed" | "unsubscribed" | "none";

export function marketingStatus(marketing: CustomerMarketing | null): MarketingStatus {
  if (marketing?.optIn) return "subscribed";
  if (marketing?.optOutAt) return "unsubscribed";
  return "none";
}

/** A qué correo le llega una campaña, o `null` si no aceptó (o ya no hay correo). */
export function marketingEmail(
  marketing: CustomerMarketing | null,
  fallbackEmail: string | null,
): string | null {
  if (!marketing?.optIn) return null;
  return marketing.email ?? fallbackEmail ?? null;
}

export const MARKETING_OPT_OUT_LABELS: Record<MarketingOptOutReason, string> = {
  link: "Se dio de baja",
  team: "Lo quitó el equipo",
  bounce: "Su correo rebotó",
  complaint: "Lo marcó como spam",
};

/**
 * ¿Puede el equipo prenderle las promociones? Sólo con correo y si no se dio de baja él (o su
 * correo rebotó o lo marcó como spam): de ahí sólo vuelve si lo pide desde la tienda.
 */
export function teamCanOptIn(
  marketing: CustomerMarketing | null,
  email: string | null,
): { ok: true } | { ok: false; reason: string } {
  if (!email) return { ok: false, reason: "Ponle un correo al cliente primero" };
  if (marketing?.optOutAt && marketing.optOutReason && marketing.optOutReason !== "team") {
    return {
      ok: false,
      reason: `${MARKETING_OPT_OUT_LABELS[marketing.optOutReason]}: sólo vuelve si lo pide desde la tienda`,
    };
  }
  return { ok: true };
}
