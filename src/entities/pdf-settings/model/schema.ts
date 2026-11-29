import { z } from "zod";

/**
 * Documentos PDF (Ajustes 2, patrón de Runa Forge): lo que la cotización, la nota de venta y la
 * remisión dicen de la bodega. Vive en `workspaces/{wid}/pdfSettings/main`; el logo y el color
 * salen de Marca, para no pedirlos dos veces. Las condiciones guardadas viven aparte
 * (`pdfConditions`) y se copian a cada cotización como texto: cambiar una condición mañana no
 * reescribe un PDF que el cliente ya tiene.
 */
export const PDF_SETTINGS_DOC_ID = "main";
export const DEFAULT_PDF_VALID_DAYS = 15;

export const pdfSettingsSchema = z.object({
  /** Nombre que sale en los documentos; vacío = el de la bodega. */
  businessName: z.string().max(80).nullable().default(null),
  /** Teléfono, correo, dirección, RFC… en una o dos líneas bajo el nombre. */
  contactLine: z.string().max(200).nullable().default(null),
  /** Pie de todos los documentos (políticas, cuentas para transferir, agradecimiento). */
  footer: z.string().max(500).nullable().default(null),
  /** Vigencia que se propone al crear una cotización. */
  validDays: z.number().int().min(1).max(365).default(DEFAULT_PDF_VALID_DAYS),
  showLogo: z.boolean().default(true),
  updatedAt: z.number().nullable().optional(),
});
export type PdfSettings = z.infer<typeof pdfSettingsSchema>;

export const DEFAULT_PDF_SETTINGS: PdfSettings = pdfSettingsSchema.parse({});

export function parsePdfSettings(data: unknown): PdfSettings {
  const parsed = pdfSettingsSchema.safeParse(data ?? {});
  return parsed.success ? parsed.data : DEFAULT_PDF_SETTINGS;
}

export const pdfSettingsInputSchema = z.object({
  businessName: z.string().trim().max(80, "Máximo 80 caracteres"),
  contactLine: z.string().trim().max(200, "Máximo 200 caracteres"),
  footer: z.string().trim().max(500, "Máximo 500 caracteres"),
  validDays: z
    .string()
    .trim()
    .regex(/^\d{1,3}$/, "Días enteros")
    .refine((value) => Number(value) >= 1 && Number(value) <= 365, "De 1 a 365 días"),
  showLogo: z.boolean(),
});
export type PdfSettingsInput = z.infer<typeof pdfSettingsInputSchema>;

export const pdfConditionSchema = z.object({
  id: z.string(),
  title: z.string().min(1).max(80),
  body: z.string().min(1).max(1000),
  /** Se pone sola en cada cotización nueva. */
  defaultOn: z.boolean().default(false),
  createdAt: z.number(),
  updatedAt: z.number().nullable().optional(),
  archivedAt: z.number().nullable().default(null),
});
export type PdfCondition = z.infer<typeof pdfConditionSchema>;

export const pdfConditionInputSchema = z.object({
  title: z.string().trim().min(1, "Ponle un título").max(80, "Máximo 80 caracteres"),
  body: z.string().trim().min(1, "Escribe la condición").max(1000, "Máximo 1000 caracteres"),
  defaultOn: z.boolean(),
});
export type PdfConditionInput = z.infer<typeof pdfConditionInputSchema>;

/** Cómo entra una condición al texto de la cotización. */
export function conditionText(condition: Pick<PdfCondition, "title" | "body">): string {
  return `${condition.title}: ${condition.body}`;
}

/** Texto inicial de las condiciones de una cotización nueva: las marcadas "siempre". */
export function defaultTerms(conditions: PdfCondition[]): string {
  return conditions
    .filter((condition) => condition.defaultOn && !condition.archivedAt)
    .map(conditionText)
    .join("\n");
}

/** Agrega una condición al texto sin repetirla. */
export function appendCondition(terms: string, condition: Pick<PdfCondition, "title" | "body">) {
  const text = conditionText(condition);
  if (terms.includes(text)) return terms;
  return terms.trim() ? `${terms.trimEnd()}\n${text}` : text;
}
