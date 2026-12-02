import { NextResponse } from "next/server";
import { z } from "zod";
import { RECEIVE_CONDITIONS } from "@/entities/inventory/model/schema";
import { createInventoryEntry } from "@/entities/purchase-order/server";
import { guardInventory, inventoryErrorResponse } from "../_lib/guard";

const bodySchema = z.object({
  workspaceId: z.string().min(1),
  notes: z.string().trim().max(500).default(""),
  lines: z
    .array(
      z.object({
        productId: z.string().min(1).max(128),
        condition: z.enum(RECEIVE_CONDITIONS),
        qty: z.number().int().min(1).max(10_000).default(1),
        serials: z.array(z.string().max(200)).max(500).default([]),
        unitCostCents: z.number().int().nonnegative().max(10_000_000_000).nullable().default(null),
      }),
    )
    .min(1, "Agrega al menos un producto")
    .max(100),
});

/**
 * Entrada de inventario directa (Ajustes 2): mercancía que ya está en la bodega entra a la
 * principal sin capturar ni recibir una orden de compra. Sólo el admin de la principal: lleva
 * costos y la orden que la respalda los guarda.
 */
export async function POST(request: Request) {
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return NextResponse.json(
      { error: body.error.issues[0]?.message ?? "Petición inválida" },
      { status: 400 },
    );
  }
  const guard = await guardInventory(request, body.data.workspaceId, ["admin"], {
    module: "inventoryGlobal",
    flag: null,
    deniedMessage: "Sólo el admin de la bodega principal da entradas de inventario",
  });
  if (!guard.ok) return guard.response;
  try {
    const result = await createInventoryEntry(guard.context.db, {
      workspaceId: body.data.workspaceId,
      lines: body.data.lines,
      notes: body.data.notes,
      actorUid: guard.context.uid,
      actorName: guard.context.actorName,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return inventoryErrorResponse("POST /api/inventory/entry", error, {
      workspaceId: body.data.workspaceId,
    });
  }
}
