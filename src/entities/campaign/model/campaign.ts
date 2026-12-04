import { z } from "zod";
import { marketingEmail, type CustomerMarketing } from "@/entities/customer/model/marketing";

/**
 * Campañas de una bodega a sus clientes (Fase 25, D-25.4 a D-25.9). Sólo a quien aceptó, con tope
 * mensual por bodega que pone el super admin, desde un remitente aparte y con baja en cada correo.
 */
export const CAMPAIGN_INACTIVE_DAYS = [0, 30, 60, 90] as const;
export type CampaignInactiveDays = (typeof CAMPAIGN_INACTIVE_DAYS)[number];

export const CAMPAIGN_SUBJECT_MAX = 120;
export const CAMPAIGN_BODY_MAX = 3000;

export const campaignContentSchema = z.object({
  subject: z
    .string()
    .trim()
    .min(3, "Escribe el asunto")
    .max(CAMPAIGN_SUBJECT_MAX, `Máximo ${CAMPAIGN_SUBJECT_MAX} caracteres`),
  body: z
    .string()
    .trim()
    .min(10, "Escribe el mensaje")
    .max(CAMPAIGN_BODY_MAX, `Máximo ${CAMPAIGN_BODY_MAX} caracteres`),
  /** Producto que sale con su foto y un botón que lo abre en la tienda (opcional). */
  productId: z.string().min(1).max(128).nullable().default(null),
  /** Texto del botón; vacío = "Ver en la tienda". */
  buttonLabel: z.string().trim().max(40, "Máximo 40 caracteres").default(""),
  /** 0 = todos los que aceptaron; si no, sólo los que no compran desde hace esos días. */
  inactiveDays: z
    .number()
    .int()
    .refine((value) => (CAMPAIGN_INACTIVE_DAYS as readonly number[]).includes(value))
    .default(0),
});
export type CampaignContent = z.infer<typeof campaignContentSchema>;

export const CAMPAIGN_INACTIVE_LABELS: Record<CampaignInactiveDays, string> = {
  0: "Todos los que aceptaron",
  30: "No compran hace 30 días",
  60: "No compran hace 60 días",
  90: "No compran hace 90 días",
};

/** Párrafos del correo: cada renglón del texto es uno. */
export function campaignParagraphs(body: string): string[] {
  return body
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

/** Mes de la cuenta del tope (`2026-12`), en hora de México. */
export function campaignMonth(now: number): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Mexico_City",
    year: "numeric",
    month: "2-digit",
  }).format(new Date(now));
}

/** Tope mensual de la bodega: entero mayor que cero o 0 (= campañas apagadas, D-25.5). */
export function parseCampaignLimit(value: unknown): number {
  return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : 0;
}

export const CAMPAIGN_LIMIT_MAX = 100_000;

export type CampaignCandidate = {
  linkId: string;
  personId: string;
  email: string | null;
  marketing: CustomerMarketing | null;
  archivedAt: number | null;
};

/**
 * A quién va: los que aceptaron, con correo, sin archivar y (si se pidió) sin compras desde la
 * fecha de corte. Un correo repetido (dos clientes con el mismo) se manda una vez.
 */
export function campaignAudience(
  candidates: CampaignCandidate[],
  recentBuyers: Set<string> | null,
): Array<{ linkId: string; email: string }> {
  const seen = new Set<string>();
  const audience: Array<{ linkId: string; email: string }> = [];
  for (const candidate of candidates) {
    if (candidate.archivedAt) continue;
    if (recentBuyers?.has(candidate.personId)) continue;
    const email = marketingEmail(candidate.marketing, candidate.email)?.trim().toLowerCase();
    if (!email || seen.has(email)) continue;
    seen.add(email);
    audience.push({ linkId: candidate.linkId, email });
  }
  return audience;
}

export const campaignSchema = z.object({
  id: z.string(),
  locationId: z.string(),
  subject: z.string(),
  body: z.string(),
  productId: z.string().nullable().default(null),
  inactiveDays: z.number().int().default(0),
  recipients: z.number().int(),
  sent: z.number().int().default(0),
  failed: z.number().int().default(0),
  createdByName: z.string().nullable().default(null),
  createdAt: z.number(),
});
export type Campaign = z.infer<typeof campaignSchema>;
