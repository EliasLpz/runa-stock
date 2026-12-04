import { z } from "zod";

/**
 * Solicitudes del punto a la bodega principal (Fase 11, D-11.1): `restock` (productos y
 * cantidades) o `ask` (pregunta libre). Las crea la gente del punto; las contesta admin o ventas
 * de la principal. Una `restock` se cumple al enviar la asignación que la atiende (D-11.3): eso lo
 * escribe el servidor (`transferId`).
 */
export const REQUEST_TYPES = ["restock", "ask"] as const;
export type RequestType = (typeof REQUEST_TYPES)[number];

export const REQUEST_STATUSES = ["open", "answered", "fulfilled", "declined"] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export const REQUEST_STATUS_LABELS: Record<RequestStatus, string> = {
  open: "Pendiente",
  answered: "Contestada",
  fulfilled: "Surtida",
  declined: "No se surte",
};

export const MAX_REQUEST_LINES = 30;

/** Lo que el punto pide (Ajustes 4): cualquier condición que se asigna, no sólo lo vendible. */
export const REQUEST_CONDITIONS = [
  "new",
  "good",
  "detail",
  "repairable",
  "scrap",
  "parts",
] as const;

export const requestLineSchema = z.object({
  productId: z.string().min(1).max(128),
  productName: z.string().max(200),
  condition: z.enum(REQUEST_CONDITIONS).default("good"),
  qty: z.number().int().min(1).max(10_000),
});
export type RequestLine = z.infer<typeof requestLineSchema>;

export const branchRequestSchema = z.object({
  id: z.string(),
  branchId: z.string(),
  branchName: z.string(),
  type: z.enum(REQUEST_TYPES),
  lines: z.array(requestLineSchema),
  text: z.string().nullable(),
  status: z.enum(REQUEST_STATUSES),
  answer: z.string().nullable(),
  answeredByName: z.string().nullable(),
  answeredAt: z.number().nullable(),
  transferId: z.string().nullable(),
  createdBy: z.string(),
  createdByName: z.string().nullable(),
  createdAt: z.number(),
  updatedAt: z.number().nullable(),
});
export type BranchRequest = z.infer<typeof branchRequestSchema>;

const optionalText = z
  .string()
  .trim()
  .max(1000)
  .nullable()
  .default(null)
  .transform((value) => (value ? value : null));

export const branchRequestInputSchema = z
  .object({
    type: z.enum(REQUEST_TYPES),
    lines: z.array(requestLineSchema).max(MAX_REQUEST_LINES).default([]),
    text: optionalText,
  })
  .refine((input) => input.type !== "restock" || input.lines.length > 0, {
    message: "Agrega al menos un producto",
  })
  .refine((input) => input.type !== "ask" || (input.text?.length ?? 0) >= 3, {
    message: "Escribe tu pregunta",
  });
export type BranchRequestInput = z.infer<typeof branchRequestInputSchema>;

/** Abiertas para la principal: lo que pide acción. */
export function isPending(request: Pick<BranchRequest, "status">): boolean {
  return request.status === "open";
}

/** Una `restock` se puede convertir en asignación mientras no esté cerrada. */
export function canFulfill(request: Pick<BranchRequest, "type" | "status">): boolean {
  return request.type === "restock" && (request.status === "open" || request.status === "answered");
}
