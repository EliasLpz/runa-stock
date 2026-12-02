import { NextResponse } from "next/server";
import { z } from "zod";
import {
  featureOverridesInputSchema,
  featurePilotsInputSchema,
  setWorkspaceFeatureOverrides,
} from "@/entities/workspace/server";
import { getAdminFirestore } from "@/shared/api/firebase-admin";
import { logger } from "@/shared/lib/logger";
import { authorizeRequest } from "@/shared/lib/verifyRequestUser";

const bodySchema = z.object({
  overrides: featureOverridesInputSchema.default({}),
  pilots: featurePilotsInputSchema.optional(),
});

/**
 * Banderas propias de una bodega (Fase 15, D-15.2): sólo el super admin. `true`/`false` fija la
 * bandera para esa bodega y `null` la regresa a la global. `pilots` (Fase 18, D-18.1) mete o saca
 * a la bodega del piloto de una bandera. `firestore.rules` no deja que ningún cliente escriba
 * `featureOverrides` ni `featurePilots`.
 */
export async function POST(
  request: Request,
  context: RouteContext<"/api/admin/workspaces/[wid]/features">,
) {
  const auth = await authorizeRequest(request, { requirePlatformAdmin: true });
  if (!auth.ok) return auth.response;

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: "Servidor sin credenciales" }, { status: 503 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });

  const { wid } = await context.params;
  try {
    const saved = await setWorkspaceFeatureOverrides(db, {
      workspaceId: wid,
      changes: parsed.data.overrides,
      pilots: parsed.data.pilots,
      actorUid: auth.user.uid,
    });
    if (!saved) return NextResponse.json({ error: "La bodega no existe" }, { status: 404 });
    return NextResponse.json(saved);
  } catch (error) {
    logger.serverError("POST /api/admin/workspaces/[wid]/features", error, { wid });
    return NextResponse.json({ error: "No se pudieron guardar las banderas" }, { status: 500 });
  }
}
