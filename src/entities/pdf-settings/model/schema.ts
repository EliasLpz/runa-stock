import { z } from "zod";
import { PDF_CONDITION_CATEGORIES } from "./categories";

/**
 * Documentos PDF (Ajustes 2, patrón de Runa Forge): lo que la cotización, la nota de venta y la
 * remisión dicen de la bodega. Vive en `workspaces/{wid}/pdfSettings/main`; el logo y el color
 * salen de Marca, para no pedirlos dos veces. Las condiciones guardadas viven aparte
 * (`pdfConditions`) y se copian a cada cotización como texto: cambiar una condición mañana no
 * reescribe un PDF que el cliente ya tiene.
 */
export const PDF_SETTINGS_DOC_ID = "main";
export const DEFAULT_PDF_VALID_DAYS = 15;
/** IVA que ya traen los precios (Ajustes 8: incluido, sólo se desglosa). 0 = no se desglosa. */
export const DEFAULT_TAX_PCT = 16;

export const pdfSettingsSchema = z.object({
  /** Nombre del negocio en los documentos; vacío = sólo el logo. */
  businessName: z.string().max(80).nullable().default(null),
  /** Datos de contacto, cada uno en su campo; salen en una línea bajo el nombre. */
  phone: z.string().max(30).nullable().default(null),
  email: z.string().max(120).nullable().default(null),
  address: z.string().max(200).nullable().default(null),
  website: z.string().max(120).nullable().default(null),
  taxId: z.string().max(20).nullable().default(null),
  /** Pie de todos los documentos (políticas, cuentas para transferir, agradecimiento). */
  footer: z.string().max(500).nullable().default(null),
  /** Vigencia que se propone al crear una cotización. */
  validDays: z.number().int().min(1).max(365).default(DEFAULT_PDF_VALID_DAYS),
  showLogo: z.boolean().default(true),
  /**
   * Tasa de IVA con la que se desglosa el total de una cotización (Ajustes 8). Los precios ya lo
   * traen: el desglose dice cuánto del total es impuesto, no lo suma. 0 = no se desglosa.
   */
  taxPct: z.number().min(0).max(100).default(DEFAULT_TAX_PCT),
  /** Texto de fondo, en diagonal, en todas las páginas (patrón de Runa Forge). */
  watermarkEnabled: z.boolean().default(false),
  watermarkText: z.string().max(40).nullable().default(null),
  updatedAt: z.number().nullable().optional(),
});
export type PdfSettings = z.infer<typeof pdfSettingsSchema>;

export const DEFAULT_PDF_SETTINGS: PdfSettings = pdfSettingsSchema.parse({});

export function parsePdfSettings(data: unknown): PdfSettings {
  const parsed = pdfSettingsSchema.safeParse(data ?? {});
  return parsed.success ? parsed.data : DEFAULT_PDF_SETTINGS;
}

const emailInput = z
  .string()
  .trim()
  .max(120, "Máximo 120 caracteres")
  .refine(
    (value) => value === "" || z.string().email().safeParse(value).success,
    "Correo inválido",
  );

export const pdfSettingsInputSchema = z.object({
  businessName: z.string().trim().max(80, "Máximo 80 caracteres"),
  phone: z.string().trim().max(30, "Máximo 30 caracteres"),
  email: emailInput,
  address: z.string().trim().max(200, "Máximo 200 caracteres"),
  website: z.string().trim().max(120, "Máximo 120 caracteres"),
  taxId: z.string().trim().max(20, "Máximo 20 caracteres"),
  footer: z.string().trim().max(500, "Máximo 500 caracteres"),
  validDays: z
    .string()
    .trim()
    .regex(/^\d{1,3}$/, "Días enteros")
    .refine((value) => Number(value) >= 1 && Number(value) <= 365, "De 1 a 365 días"),
  showLogo: z.boolean(),
  taxPct: z
    .string()
    .trim()
    .regex(/^\d{1,3}(\.\d{1,2})?$/, "Porcentaje, hasta dos decimales")
    .refine((value) => Number(value) <= 100, "De 0 a 100"),
  watermarkEnabled: z.boolean(),
  watermarkText: z.string().trim().max(40, "Máximo 40 caracteres"),
});
export type PdfSettingsInput = z.infer<typeof pdfSettingsInputSchema>;

export const pdfConditionSchema = z.object({
  id: z.string(),
  title: z.string().min(1).max(80),
  body: z.string().min(1).max(1000),
  /** Grupo en el que sale (sin el campo, "Otras"). */
  category: z.enum(PDF_CONDITION_CATEGORIES).catch("other").default("other"),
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
  category: z.enum(PDF_CONDITION_CATEGORIES),
  defaultOn: z.boolean(),
});
export type PdfConditionInput = z.infer<typeof pdfConditionInputSchema>;

// ------------------------------------------------------------------ contacto por punto (1.1.6)

/**
 * Datos de contacto propios de un punto (`pdfSettings/{branchId}`, 1.1.6): cada punto vende con su
 * tienda, así que su PDF, el seguimiento de sus pedidos y el `Reply-To` de sus correos de pedido
 * dicen su teléfono, su correo y su dirección. Lo vacío se toma de la bodega (`pdfSettings/main`);
 * marca, RFC, pie y condiciones siguen siendo de la bodega.
 *
 * Decisión de Elias (30-nov-2026): sólo lo edita el admin de ese punto; ni el dueño ni el admin de
 * la principal (lo ven, no lo cambian). Espejo en `firestore.rules`.
 */
export const pdfLocationContactSchema = z.object({
  businessName: z.string().max(80).nullable().default(null),
  phone: z.string().max(30).nullable().default(null),
  email: z.string().max(120).nullable().default(null),
  address: z.string().max(200).nullable().default(null),
  updatedAt: z.number().nullable().optional(),
  updatedByName: z.string().max(80).nullable().optional(),
});
export type PdfLocationContact = z.infer<typeof pdfLocationContactSchema>;

export function parsePdfLocationContact(data: unknown): PdfLocationContact | null {
  if (!data) return null;
  const parsed = pdfLocationContactSchema.safeParse(data);
  return parsed.success ? parsed.data : null;
}

export const pdfLocationContactInputSchema = z.object({
  businessName: z.string().trim().max(80, "Máximo 80 caracteres"),
  phone: z.string().trim().max(30, "Máximo 30 caracteres"),
  email: emailInput,
  address: z.string().trim().max(200, "Máximo 200 caracteres"),
});
export type PdfLocationContactInput = z.infer<typeof pdfLocationContactInputSchema>;

type ContactFields = Pick<PdfSettings, "businessName" | "phone" | "email" | "address">;

/** Los datos de la bodega con los del punto encima: un campo del punto lleno gana; vacío, no. */
export function withLocationContact<T extends ContactFields>(
  settings: T,
  contact: PdfLocationContact | null,
): T {
  if (!contact) return settings;
  const pick = (own: string | null, base: string | null) => (own && own.trim() ? own : base);
  return {
    ...settings,
    businessName: pick(contact.businessName, settings.businessName),
    phone: pick(contact.phone, settings.phone),
    email: pick(contact.email, settings.email),
    address: pick(contact.address, settings.address),
  };
}

/** Línea de contacto del encabezado: lo que esté lleno, en orden y separado por puntos. */
export function pdfContactLine(
  settings: Pick<PdfSettings, "phone" | "email" | "address" | "website" | "taxId">,
): string | null {
  const parts = [
    settings.phone,
    settings.email,
    settings.website,
    settings.address,
    settings.taxId ? `RFC ${settings.taxId}` : null,
  ].filter((part): part is string => Boolean(part && part.trim()));
  return parts.length > 0 ? parts.join(" · ") : null;
}

/**
 * Cuánto de un total que YA incluye IVA es impuesto: `total − total / (1 + tasa)`, en centavos.
 * Se redondea una sola vez; la base es la resta, para que base + IVA cuadre exacto con el total.
 */
export function includedTaxCents(totalCents: number, taxPct: number): number {
  if (taxPct <= 0 || totalCents <= 0) return 0;
  return totalCents - Math.round(totalCents / (1 + taxPct / 100));
}

/** Cómo entra una condición al texto de la cotización. */
export function conditionText(condition: Pick<PdfCondition, "title" | "body">): string {
  return `${condition.title}: ${condition.body}`;
}

/** Texto inicial de las condiciones de una cotización nueva: las marcadas "siempre". */
export function defaultTerms(conditions: PdfCondition[]): string {
  const order = (condition: PdfCondition) => PDF_CONDITION_CATEGORIES.indexOf(condition.category);
  return conditions
    .filter((condition) => condition.defaultOn && !condition.archivedAt)
    .sort((a, b) => order(a) - order(b))
    .map(conditionText)
    .join("\n");
}

/** Agrega una condición al texto sin repetirla. */
export function appendCondition(terms: string, condition: Pick<PdfCondition, "title" | "body">) {
  const text = conditionText(condition);
  if (terms.includes(text)) return terms;
  return terms.trim() ? `${terms.trimEnd()}\n${text}` : text;
}
