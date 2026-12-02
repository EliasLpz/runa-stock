"use client";

import { useSubscription } from "@/shared/hooks/useSubscription";
import { subscribePaymentAccount } from "../api/accounts";
import type { PaymentAccount } from "../model/account";

/** La cuenta de cobro en línea de una ubicación. `null` en `locationId` = no abrir el listener. */
export function usePaymentAccount(workspaceId: string | null, locationId: string | null) {
  const key =
    workspaceId && locationId ? `workspaces/${workspaceId}/paymentAccounts/${locationId}` : null;
  const { data, isLoading, error } = useSubscription<PaymentAccount | null>(
    key,
    (onChange, onError) =>
      subscribePaymentAccount(workspaceId ?? "", locationId ?? "", onChange, onError),
    null,
    "usePaymentAccount",
  );
  return { account: data, isLoading, error };
}
