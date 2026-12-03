import { NextResponse } from "next/server";
import { z } from "zod";
import { CAMPAIGN_LIMIT_MAX } from "@/entities/campaign/model/campaign";
import { getAdminFirestore } from "@/shared/api/firebase-admin";
import { logger } from "@/shared/lib/logger";
import { authorizeRequest } from "@/shared/lib/verifyRequestUser";

const bodySchema = z.object({ limit: z.number().int().min(0).max(CAMPAIGN_LIMIT_MAX) });

/**
 * Tope mensual de correos de campaña de una bodega (Fase 25, D-25.5): sólo el super admin. 0 apaga
 * las campañas de esa bodega. Las reglas no dejan que un cliente escriba `campaignMonthlyLimit`.
 */
export async function POST(
  request: Request,
  context: RouteContext<"/api/admin/workspaces/[wid]/campaign-limit">,
) {
  const auth = await authorizeRequest(request, { requirePlatformAdmin: true });
  if (!auth.ok) return auth.response;
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: "Servidor sin credenciales" }, { status: 503 });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Tope inválido" }, { status: 400 });
  const { wid } = await context.params;
  try {
    const ref = db.collection("workspaces").doc(wid);
    if (!(await ref.get()).exists) {
      return NextResponse.json({ error: "La bodega no existe" }, { status: 404 });
    }
    await ref.update({ campaignMonthlyLimit: parsed.data.limit });
    return NextResponse.json({ limit: parsed.data.limit });
  } catch (error) {
    logger.serverError("POST /api/admin/workspaces/[wid]/campaign-limit", error, { wid });
    return NextResponse.json({ error: "No se pudo guardar el tope" }, { status: 500 });
  }
}
