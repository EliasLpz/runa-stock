"use client";

import { DEFAULT_MESSAGES, useMessageSettings, type MessageKind } from "@/entities/messaging";

/**
 * El texto de un tipo de mensaje en una ubicación (D-20.4): el propio si lo hay, si no el de
 * siempre. Pasa `null` como `workspaceId` cuando quien mira no tiene acceso a esa ubicación (la
 * regla lo niega): se usa el de siempre.
 */
export function useMessageTemplate(
  workspaceId: string | null,
  locationId: string | null,
  kind: MessageKind,
): string {
  const { settings } = useMessageSettings(workspaceId, locationId);
  return settings?.messages[kind] ?? DEFAULT_MESSAGES[kind];
}
