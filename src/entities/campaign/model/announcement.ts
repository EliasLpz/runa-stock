import { z } from "zod";

/**
 * Novedades de Runa Stock (Fase 25, D-25.1 y D-25.2): lo que Elias le cuenta a quien usa el sistema
 * en cada versión, por correo desde Super admin y, con el mismo texto, por WhatsApp.
 */
export const ANNOUNCEMENT_AUDIENCES = ["owners", "admins"] as const;
export type AnnouncementAudience = (typeof ANNOUNCEMENT_AUDIENCES)[number];

export const ANNOUNCEMENT_AUDIENCE_LABELS: Record<AnnouncementAudience, string> = {
  owners: "Dueños de bodegas activas",
  admins: "Dueños y admins",
};

export const ANNOUNCEMENT_MAX_POINTS = 8;
/** Tope de destinatarios guardados en la bitácora (el documento no crece sin límite). */
export const ANNOUNCEMENT_LOG_MAX = 1000;

const httpsUrl = z
  .string()
  .trim()
  .max(300)
  .refine((value) => value === "" || /^https:\/\/\S+$/.test(value), "Debe empezar con https://");

export const announcementInputSchema = z.object({
  title: z.string().trim().min(3, "Escribe un título").max(120, "Máximo 120 caracteres"),
  points: z
    .array(z.string().trim().max(300, "Máximo 300 caracteres por punto"))
    .transform((points) => points.filter(Boolean))
    .pipe(
      z
        .array(z.string())
        .min(1, "Escribe al menos un punto")
        .max(ANNOUNCEMENT_MAX_POINTS, `Máximo ${ANNOUNCEMENT_MAX_POINTS} puntos`),
    ),
  linkUrl: httpsUrl.default(""),
  linkLabel: z.string().trim().max(40, "Máximo 40 caracteres").default(""),
  audience: z.enum(ANNOUNCEMENT_AUDIENCES),
});
export type AnnouncementInput = z.infer<typeof announcementInputSchema>;

/** El mismo contenido con el formato de WhatsApp (`*negritas*` y viñetas). */
export function announcementWhatsAppText(
  input: Pick<AnnouncementInput, "title" | "points" | "linkUrl" | "linkLabel">,
): string {
  const lines = [
    `*${input.title.trim()}*`,
    "",
    ...input.points.map((point) => `• ${point.trim()}`),
  ];
  if (input.linkUrl.trim()) {
    lines.push("", `${input.linkLabel.trim() || "Más información"}: ${input.linkUrl.trim()}`);
  }
  return lines.join("\n");
}

/** Lo que va al correo (`renderEmail`): sin marca de bodega, con la de Runa Stock. */
export function announcementEmailContent(
  input: Pick<AnnouncementInput, "title" | "points" | "linkUrl" | "linkLabel">,
) {
  return {
    preheader: input.points[0] ?? input.title,
    title: input.title,
    paragraphs: [],
    bullets: input.points,
    cta: input.linkUrl.trim()
      ? { label: input.linkLabel.trim() || "Ver más", url: input.linkUrl.trim() }
      : undefined,
    footnote: "Te llegó porque usas Runa Stock. Son avisos del servicio, no promociones.",
  };
}

/** Quién puede recibir una novedad, con lo que hace falta para decidir. */
export type AnnouncementCandidate = {
  email: string | null;
  /** Dueño de la bodega (o admin de alguna de sus ubicaciones). */
  kind: "owner" | "admin";
  workspaceStatus: "pending" | "active" | "suspended";
  userStatus: "active" | "suspended" | null;
};

/** Correos a los que va una novedad: bodegas activas, cuentas activas, sin repetidos. */
export function announcementRecipients(
  candidates: AnnouncementCandidate[],
  audience: AnnouncementAudience,
): string[] {
  const emails = new Set<string>();
  for (const candidate of candidates) {
    if (candidate.workspaceStatus !== "active" || candidate.userStatus === "suspended") continue;
    if (candidate.kind === "admin" && audience === "owners") continue;
    const email = candidate.email?.trim().toLowerCase();
    if (email && z.string().email().safeParse(email).success) emails.add(email);
  }
  return [...emails].sort();
}

export const announcementSchema = z.object({
  id: z.string(),
  title: z.string(),
  points: z.array(z.string()),
  linkUrl: z.string().default(""),
  linkLabel: z.string().default(""),
  audience: z.enum(ANNOUNCEMENT_AUDIENCES),
  status: z.enum(["sending", "sent"]),
  recipients: z.number().int(),
  sent: z.number().int().default(0),
  failed: z.array(z.string()).default([]),
  sentByName: z.string().nullable().default(null),
  createdAt: z.number(),
  sentAt: z.number().nullable().default(null),
});
export type Announcement = z.infer<typeof announcementSchema>;
