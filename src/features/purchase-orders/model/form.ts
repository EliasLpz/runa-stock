import { z } from "zod";
import type { PurchaseOrder, PurchaseOrderInput } from "@/entities/purchase-order";
import { centsToInput, parsePesosInput } from "@/shared/lib/money";

const pesos = (required: boolean) =>
  z
    .string()
    .trim()
    .refine((value) => {
      const cents = parsePesosInput(value);
      return required ? cents !== null && !Number.isNaN(cents) : !Number.isNaN(cents);
    }, "Monto inválido (ej. 1250.50)");

export const lineFormSchema = z.discriminatedUnion("kind", [
  z.object({
    lineId: z.string().optional(),
    kind: z.literal("item"),
    productId: z.string().min(1, "Elige el producto"),
    label: z.string().max(120),
    qty: z
      .string()
      .regex(/^\d+$/, "Cantidad inválida")
      .refine((v) => Number(v) >= 1, "Mínimo 1"),
    unitCost: pesos(true),
    receivedQty: z.number().optional(),
  }),
  z.object({
    lineId: z.string().optional(),
    kind: z.literal("bundle"),
    productId: z.string().optional(),
    label: z.string().trim().min(1, "Ponle nombre a la caja").max(120),
    total: pesos(true),
    receivedQty: z.number().optional(),
  }),
]);
export type LineFormValues = z.infer<typeof lineFormSchema>;

export const purchaseOrderFormSchema = z.object({
  supplierId: z.string(),
  purchasedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida"),
  totalPaid: pesos(true),
  notes: z.string().max(2000),
  lines: z.array(lineFormSchema).min(1, "Agrega al menos una línea"),
});
export type PurchaseOrderFormValues = z.infer<typeof purchaseOrderFormSchema>;

function cents(value: string): number {
  const parsed = parsePesosInput(value);
  return parsed === null || Number.isNaN(parsed) ? 0 : parsed;
}

/** `YYYY-MM-DD` del día local → ms a mediodía (evita que el huso lo mueva de día). */
export function dateInputToMs(value: string): number {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day, 12).getTime();
}

export function msToDateInput(ms: number): string {
  const date = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function lineFormCents(line: LineFormValues): number {
  return line.kind === "bundle" ? cents(line.total) : Number(line.qty || 0) * cents(line.unitCost);
}

export function formToInput(values: PurchaseOrderFormValues, photos: string[]): PurchaseOrderInput {
  return {
    supplierId: values.supplierId || null,
    purchasedAt: dateInputToMs(values.purchasedOn),
    totalPaidCents: cents(values.totalPaid),
    notes: values.notes.trim(),
    photos,
    lines: values.lines.map((line) =>
      line.kind === "item"
        ? {
            lineId: line.lineId,
            kind: "item" as const,
            productId: line.productId,
            label: line.label.trim(),
            qty: Number(line.qty),
            unitCostCents: cents(line.unitCost),
          }
        : {
            lineId: line.lineId,
            kind: "bundle" as const,
            label: line.label.trim(),
            bundleTotalCents: cents(line.total),
          },
    ),
  };
}

export function orderToForm(order: PurchaseOrder | null, today: string): PurchaseOrderFormValues {
  if (!order) {
    return { supplierId: "", purchasedOn: today, totalPaid: "", notes: "", lines: [] };
  }
  return {
    supplierId: order.supplierId ?? "",
    purchasedOn: msToDateInput(order.purchasedAt),
    totalPaid: centsToInput(order.totalPaidCents ?? null),
    notes: order.notes ?? "",
    lines: order.lines.map((line) =>
      line.kind === "item"
        ? {
            lineId: line.lineId,
            kind: "item" as const,
            productId: line.productId ?? "",
            label: line.label,
            qty: String(line.qty ?? 1),
            unitCost: centsToInput(line.unitCostCents ?? null),
            receivedQty: line.receivedQty,
          }
        : {
            lineId: line.lineId,
            kind: "bundle" as const,
            label: line.label,
            total: centsToInput(line.bundleTotalCents ?? null),
            receivedQty: line.receivedQty,
          },
    ),
  };
}
