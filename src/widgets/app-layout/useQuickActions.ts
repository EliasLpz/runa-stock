"use client";

import { useRouter } from "next/navigation";
import { MAIN_LOCATION_ID } from "@/entities/location";
import { useModuleAccess } from "@/entities/module-access";
import { useCurrentWorkspaceSlug } from "@/entities/session";
import { canWriteModule, useInventoryAccess } from "@/entities/team";
import { openQuickSale } from "@/features/sales";
import { availableActions, type QuickAction, type QuickActionContext } from "./quick-actions";

/** Acciones del día que la sesión puede hacer en la ubicación activa, y cómo dispararlas. */
export function useQuickActions(): {
  actions: QuickAction[];
  context: QuickActionContext | null;
  run: (action: QuickAction) => void;
} {
  const router = useRouter();
  const slug = useCurrentWorkspaceSlug();
  const access = useModuleAccess();
  const inventory = useInventoryAccess();
  const { locationId, role } = access;
  const context: QuickActionContext | null =
    access.isLoading || locationId === null
      ? null
      : {
          atMain: locationId === MAIN_LOCATION_ID,
          open: (module) => access.isOpen(module),
          write: (module) => access.isOpen(module) && canWriteModule(module, locationId, role),
          seesCosts: inventory.seesCosts,
        };
  const actions = context ? availableActions(context) : [];

  function run(action: QuickAction) {
    if (action.quickSale) {
      openQuickSale();
      return;
    }
    if (action.path) router.push(`/${slug}${action.path}`);
  }

  return { actions, context, run };
}
