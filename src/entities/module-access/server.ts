import "server-only";
import { NextResponse } from "next/server";
import type { AppModule } from "@/entities/team/model/permissions";
import { MODULE_LABELS, parseBlockedModules } from "./model/module-access";

/** Punto de entrada **sólo de servidor** (FIX-2018): lo puro del modelo, sin hooks de cliente. */
export {
  BLOCKABLE_MODULES,
  isModuleFlagOn,
  MAX_BLOCK_NOTE_LENGTH,
  MODULE_FLAG,
  MODULE_LABELS,
  parseBlockedModules,
} from "./model/module-access";

/**
 * Fase 19 · La gemela de servidor de `ModuleGuard`: una cuenta con el módulo apagado recibe 403 en
 * sus rutas, en cualquier bodega. Va DESPUÉS de la bandera (que responde 404, D-15.4) y ANTES del
 * rol, en el mismo orden que `resolveModuleBlock`. Aplica también al super admin: es su propio
 * interruptor y "Super admin" no es un módulo, así que siempre puede volver a abrirlo.
 *
 * `null` = abierto.
 */
export function assertModuleOpen(
  actor: { blockedModules: readonly string[] },
  module: AppModule,
): NextResponse | null {
  if (!parseBlockedModules(actor.blockedModules).includes(module)) return null;
  return NextResponse.json(
    {
      error: `${MODULE_LABELS[module]} está en mantenimiento para tu cuenta`,
      code: "module-blocked",
    },
    { status: 403 },
  );
}
