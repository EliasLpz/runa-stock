"use client";

import { useActiveLocation } from "@/entities/location";
import { useCurrentUserId, useCurrentWorkspaceId } from "@/entities/session";
import type { AppModule } from "@/entities/team";
import { useUserProfile } from "@/entities/user";
import { useWorkspaceFeatureFlags } from "@/entities/workspace";
import {
  isModuleFlagOn,
  parseBlockedModules,
  resolveModuleBlock,
  type ModuleBlockReason,
} from "../model/module-access";

/**
 * Las cuatro capas para la sesión y la ubicación activas (Fase 19). Lo usan el menú, `ModuleGuard`,
 * las pestañas de Ajustes e Inicio: si uno abre un módulo, los demás también.
 *
 * - `blockOf(module)`: el motivo por el que está cerrado, o `null`.
 * - `isOpen(module)`: abierto del todo (bandera, cuenta y rol).
 * - `isEnabled(module)`: bandera y cuenta, sin el rol; para pantallas que ya revisan el permiso
 *   fino por su lado (p. ej. "vende en esta ubicación").
 * - `isLoading`: mientras llegan el perfil y las banderas. Quien pinta el menú espera: los
 *   defaults son "todo encendido" y un módulo apagado asomaría en un parpadeo (FIX-2029).
 */
export function useModuleAccess() {
  const uid = useCurrentUserId();
  const { profile, isLoading: profileLoading } = useUserProfile(uid);
  const workspaceId = useCurrentWorkspaceId();
  const { flags, isLoading: flagsLoading } = useWorkspaceFeatureFlags(workspaceId);
  const { locationId, role } = useActiveLocation();
  const blockedModules = parseBlockedModules(profile?.blockedModules);

  function blockOf(module: AppModule): ModuleBlockReason | null {
    return resolveModuleBlock({ module, flags, blockedModules, locationId, role });
  }

  return {
    blockOf,
    isOpen: (module: AppModule) => blockOf(module) === null,
    isEnabled: (module: AppModule) =>
      isModuleFlagOn(module, flags) && !blockedModules.includes(module),
    blockedModules,
    blockNote: profile?.blockedModulesNote ?? null,
    flags,
    locationId,
    role,
    isLoading: profileLoading || flagsLoading,
  };
}
