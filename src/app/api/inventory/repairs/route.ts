import { NextResponse } from "next/server";
import { z } from "zod";
import { DEFAULT_REPAIR_DAYS } from "@/entities/inventory/model/repair";
import { CONDITIONS } from "@/entities/inventory/model/schema";
import { sendToRepair } from "@/entities/inventory/server";
import { guardInventory, inventoryErrorResponse } from "../_lib/guard";
import { INVENTORY_DENIED, INVENTORY_ROLES, optionalNotes } from "../_lib/schemas";

const DAY_MS = 24 * 60 * 60 * 1000;

const bodySchema = z.object({
  workspaceId: z.string().min(1),
  supplierId: z.string().min(1).max(128),
  target: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("unit"), unitId: z.string().min(1).max(128) }),
    z.object({
      kind: z.literal("quantity"),
      productId: z.string().min(1).max(128),
      condition: z.enum(CONDITIONS),
      qty: z.number().int().min(1).max(10_000),
    }),
  ]),
  /** Días que se espera la reparación (después se avisa como vencida). */
  expectedDays: z.number().int().min(1).max(365).default(DEFAULT_REPAIR_DAYS),
  notes: optionalNotes,
});

/** Manda piezas de la principal a un técnico (D-5.3). Admin u operaciones de la principal. */
export async function POST(request: Request) {
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const guard = await guardInventory(request, body.data.workspaceId, INVENTORY_ROLES, {
    module: "repairs",
    flag: null,
    deniedMessage: INVENTORY_DENIED,
  });
  if (!guard.ok) return guard.response;
  try {
    const { expectedDays, ...rest } = body.data;
    const result = await sendToRepair(guard.context.db, {
      ...rest,
      dueAt: Date.now() + expectedDays * DAY_MS,
      actorUid: guard.context.uid,
      actorName: guard.context.actorName,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return inventoryErrorResponse("POST /api/inventory/repairs", error, {
      workspaceId: body.data.workspaceId,
    });
  }
}
