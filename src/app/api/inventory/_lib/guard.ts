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
import { assertModuleOpen } from "@/entities/module-access/server";
import type { AppModule } from "@/entities/team/model/permissions";
import type { LocationRole } from "@/entities/location";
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
 * Guardia común de las rutas de compras, inventario y asignaciones: sesión válida, bandera (por
 * omisión `enablePurchaseOrders`; `null` para el inventario, que no se apaga) resuelta con los
 * overrides de la bodega (Fase 15), módulo abierto para la cuenta (Fase 19), bodega activa y rol
 * en la bodega principal dentro de `roles` (o lo que diga `authorize`).
 *
 * `module` es obligatorio a propósito: cada ruta declara de qué módulo es, y una nueva no puede
 * olvidarlo. `null` sólo para lo que usan varios módulos (p. ej. la disponibilidad).
 */
export async function guardInventory(
  request: Request,
  workspaceId: string,
  roles: LocationRole[],
  options: {
    /** Módulo de la ruta (Fase 19): con él apagado a la cuenta responde 403. */
    module: AppModule | null;
    flag?: FeatureFlagKey | null;
    deniedMessage?: string;
    /** Reemplaza la revisión de rol en la principal (p. ej. el punto destino de una asignación). */
    authorize?: (actor: WorkspaceActor, db: Firestore) => Promise<boolean>;
  },
): Promise<{ ok: true; context: InventoryContext } | { ok: false; response: NextResponse }> {
  const auth = await authorizeRequest(request);
  if (!auth.ok) return auth;
  const flag = options.flag === undefined ? "enablePurchaseOrders" : options.flag;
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
  // D-15.4: apagado en la global o en esta bodega = 404, como si la ruta no existiera. Una bandera
  // en "Sólo piloto" (D-18.1) vale sólo para las bodegas piloto.
  const disabled = flag ? await assertFeatureEnabled(flag, actor.workspace) : null;
  if (disabled) return { ok: false, response: disabled };
  const blocked = options.module ? assertModuleOpen(actor, options.module) : null;
  if (blocked) return { ok: false, response: blocked };
  const role = roleAtLocation(actor, "main");
  const allowed = options.authorize
    ? await options.authorize(actor, db)
    : role !== null && roles.includes(role);
  if (!allowed) {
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
