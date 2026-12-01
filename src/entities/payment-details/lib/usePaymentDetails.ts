"use client";

import { useSubscription } from "@/shared/hooks/useSubscription";
import { subscribePaymentDetails, subscribePaymentStatus } from "../api/payment-details";
import type { PaymentDetails, PaymentStatus } from "../model/schema";

/**
 * Datos de pago de una ubicación. Pasa `null` como `locationId` cuando quien mira no puede leerlos
 * (el dueño en un punto ajeno): la regla los niega y no tiene caso abrir el listener.
 */
export function usePaymentDetails(workspaceId: string | null, locationId: string | null) {
  const key =
    workspaceId && locationId ? `workspaces/${workspaceId}/paymentDetails/${locationId}` : null;
  const { data, isLoading, error } = useSubscription<PaymentDetails | null>(
    key,
    (onChange, onError) =>
      subscribePaymentDetails(workspaceId ?? "", locationId ?? "", onChange, onError),
    null,
    "usePaymentDetails",
  );
  return { details: data, isLoading, error };
}

export function usePaymentStatus(workspaceId: string | null, locationId: string | null) {
  const key =
    workspaceId && locationId ? `workspaces/${workspaceId}/paymentStatus/${locationId}` : null;
  const { data, isLoading } = useSubscription<PaymentStatus | null>(
    key,
    (onChange, onError) =>
      subscribePaymentStatus(workspaceId ?? "", locationId ?? "", onChange, onError),
    null,
    "usePaymentStatus",
  );
  return { status: data, isLoading };
}
