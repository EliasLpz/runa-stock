import "server-only";
import { NextResponse } from "next/server";
import type { FeatureFlagKey } from "@/entities/feature-flags";
import { assertFeatureEnabled } from "@/entities/feature-flags/server";
import {
  loadActorName,
  loadWorkspaceActor,
  roleAtLocation,
  type WorkspaceActor,
} from "@/entities/member/server";
import { InventoryError } from "@/entities/inventory/server";
import { getAdminFirestore } from "@/shared/api/firebase-admin";
import { logger } from "@/shared/lib/logger";
import { authorizeRequest } from "@/shared/lib/verifyRequestUser";

type Firestore = NonNullable<ReturnType<typeof getAdminFirestore>>;

export type InventoryContext = {
  db: Firestore;
  actor: WorkspaceActor;
  uid: string;
  actorName: string | null;
};

/**
 * Guardia común de las rutas de compras e inventario: sesión válida, bandera (por omisión
 * `enablePurchaseOrders`; `null` para el inventario, que no se apaga), bodega activa y rol en la bodega principal dentro de `roles`
 * (`admin` para lo que lleva costos; `admin`/`operaciones` para recibir).
 */
export async function guardInventory(
  request: Request,
  workspaceId: string,
  roles: Array<"admin" | "operaciones">,
  options: { flag?: FeatureFlagKey | null; deniedMessage?: string } = {},
): Promise<{ ok: true; context: InventoryContext } | { ok: false; response: NextResponse }> {
  const auth = await authorizeRequest(request);
  if (!auth.ok) return auth;
  const flag = options.flag === undefined ? "enablePurchaseOrders" : options.flag;
  const disabled = flag ? await assertFeatureEnabled(flag) : null;
  if (disabled) return { ok: false, response: disabled };
  const db = getAdminFirestore();
  if (!db) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Servidor sin credenciales" }, { status: 503 }),
    };
  }
  const actor = await loadWorkspaceActor(db, workspaceId, auth.user);
  if (!actor) {
    return {
      ok: false,
      response: NextResponse.json({ error: "La bodega no existe" }, { status: 404 }),
    };
  }
  const role = roleAtLocation(actor, "main");
  if (!role || !(roles as string[]).includes(role)) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error:
            options.deniedMessage ??
            (roles.length === 1
              ? "Sólo el admin de la bodega principal maneja compras"
              : "Sólo admin u operaciones de la bodega principal reciben mercancía"),
        },
        { status: 403 },
      ),
    };
  }
  if (actor.workspace.status !== "active" && !actor.isPlatformAdmin) {
    return {
      ok: false,
      response: NextResponse.json({ error: "La bodega no está activa" }, { status: 409 }),
    };
  }
  const actorName = await loadActorName(db, auth.user.uid);
  return { ok: true, context: { db, actor, uid: auth.user.uid, actorName } };
}

/** `InventoryError` → su status; cualquier otro error → 500 registrado. */
export function inventoryErrorResponse(
  context: string,
  error: unknown,
  details: Record<string, unknown>,
): NextResponse {
  if (error instanceof InventoryError) {
    return NextResponse.json({ error: error.message, ...error.details }, { status: error.status });
  }
  logger.serverError(context, error, details);
  return NextResponse.json({ error: "No se pudo completar la operación" }, { status: 500 });
}
