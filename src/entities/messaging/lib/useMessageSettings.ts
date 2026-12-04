"use client";

import { useSubscription } from "@/shared/hooks/useSubscription";
import { subscribeMessageSettings } from "../api/message-settings";
import type { MessageSettings } from "../model/schema";

/** Textos de WhatsApp de una ubicación. Sin documento (o sin `locationId`), `null`: los de siempre. */
export function useMessageSettings(workspaceId: string | null, locationId: string | null) {
  const key =
    workspaceId && locationId ? `workspaces/${workspaceId}/messageSettings/${locationId}` : null;
  const { data, isLoading, error } = useSubscription<MessageSettings | null>(
    key,
    (onChange, onError) =>
      subscribeMessageSettings(workspaceId ?? "", locationId ?? "", onChange, onError),
    null,
    "useMessageSettings",
  );
  return { settings: data, isLoading, error };
}
