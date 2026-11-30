import { z } from "zod";
import { CONDITIONS } from "@/entities/inventory/model/schema";

const id = z.string().min(1).max(128);

/** Piezas a mover: series por id o N piezas iguales de un producto en una condición y ubicación. */
export const pieceTargetSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("units"), unitIds: z.array(id).min(1).max(100) }),
  z.object({
    kind: z.literal("quantity"),
    productId: id,
    condition: z.enum(CONDITIONS),
    locationId: z.string().min(1).max(160),
    qty: z.number().int().min(1).max(10_000),
  }),
]);

export const optionalNotes = z
  .string()
  .trim()
  .max(500)
  .nullable()
  .default(null)
  .transform((value) => (value ? value : null));

/** Lo que mueve inventario sin costos: admin u operaciones de la principal (§9.2). */
export const INVENTORY_ROLES: Array<"admin" | "operaciones"> = ["admin", "operaciones"];
export const INVENTORY_DENIED = "Sólo admin u operaciones de la bodega principal mueven inventario";
