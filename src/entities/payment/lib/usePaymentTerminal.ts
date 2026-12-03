"use client";

import { useSubscription } from "@/shared/hooks/useSubscription";
import { subscribePaymentTerminal } from "../api/terminals";
import type { PaymentTerminal } from "../model/terminal";

/** La terminal de una ubicación. `null` en `locationId` = no abrir el listener. */
export function usePaymentTerminal(workspaceId: string | null, locationId: string | null) {
  const key =
    workspaceId && locationId ? `workspaces/${workspaceId}/paymentTerminals/${locationId}` : null;
  const { data, isLoading, error } = useSubscription<PaymentTerminal | null>(
    key,
    (onChange, onError) =>
      subscribePaymentTerminal(workspaceId ?? "", locationId ?? "", onChange, onError),
    null,
    "usePaymentTerminal",
  );
  return { terminal: data, isLoading, error };
}
