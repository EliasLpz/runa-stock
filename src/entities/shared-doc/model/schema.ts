import { z } from "zod";

/**
 * Enlace público a un documento y registro de envíos (Fase 20, D-20.1, D-20.2 y D-20.6).
 *
 * El enlace `/{slug}/doc/{token}` enseña la nota o la cotización con la marca de la bodega y deja
 * descargar el PDF. El token es aleatorio (nunca el id del documento) y vive en
 * `sharedDocs/{token}`, cerrado a cliente: lo crea, lo revoca y lo lee sólo el servidor.
 */
export const SHARED_DOC_KINDS = ["sale", "quotation"] as const;
export type SharedDocKind = (typeof SHARED_DOC_KINDS)[number];

/** Lo que se puede anotar como "se mandó por WhatsApp": además de los documentos, el ticket. */
export const SHARE_LOG_TARGETS = ["sale", "quotation", "ticket"] as const;
export type ShareLogTarget = (typeof SHARE_LOG_TARGETS)[number];

/**
 * Por dónde salió. Hoy siempre `link` (se abrió WhatsApp con el mensaje armado); la API de Meta
 * (2027) anotará `api` con su acuse.
 */
export const SHARE_CHANNELS = ["link", "api"] as const;
export type ShareChannel = (typeof SHARE_CHANNELS)[number];

/** Cuántos envíos se guardan por documento (los últimos). */
export const SHARE_LOG_MAX = 10;

export const shareLogEntrySchema = z.object({
  at: z.number(),
  byName: z.string().nullable().default(null),
  /** El tipo de mensaje (`sale`, `paymentLink`…), ver `entities/messaging`. */
  messageKind: z.string(),
  channel: z.enum(SHARE_CHANNELS).catch("link"),
});
export type ShareLogEntry = z.infer<typeof shareLogEntrySchema>;

/** `shareLog` en venta, cotización y ticket: lo raro se ignora en vez de tumbar la lectura. */
export const shareLogSchema = z
  .array(z.unknown())
  .default([])
  .catch([])
  .transform((items) =>
    items.flatMap((item) => {
      const parsed = shareLogEntrySchema.safeParse(item);
      return parsed.success ? [parsed.data] : [];
    }),
  );

/** `shareToken` en venta y cotización: el enlace vigente, o `null`. */
export const shareTokenSchema = z.string().nullable().default(null).catch(null);

export function lastShare(log: ShareLogEntry[] | null | undefined): ShareLogEntry | null {
  if (!log || log.length === 0) return null;
  return log.reduce((latest, entry) => (entry.at > latest.at ? entry : latest));
}

/** Ruta del documento compartido (relativa: sirve en la plataforma y en un dominio propio). */
export function sharedDocPath(slug: string, token: string): string {
  return `/${encodeURIComponent(slug)}/doc/${encodeURIComponent(token)}`;
}

/** Formato del token: 32 bytes en base64url (43 caracteres). */
export function isShareToken(value: string): boolean {
  return /^[A-Za-z0-9_-]{43}$/.test(value);
}
