"use client";

import { useSubscription } from "@/shared/hooks/useSubscription";
import {
  subscribePaymentDetails,
  subscribePaymentStatus,
  subscribePaymentStatuses,
} from "../api/payment-details";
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

const NO_STATUSES: Record<string, PaymentStatus> = {};

/** Los "sí/no" de todas las ubicaciones. Pasa `null` si quien mira no es el dueño. */
export function usePaymentStatuses(workspaceId: string | null) {
  const { data, isLoading } = useSubscription<Record<string, PaymentStatus>>(
    workspaceId ? `workspaces/${workspaceId}/paymentStatus` : null,
    (onChange, onError) => subscribePaymentStatuses(workspaceId ?? "", onChange, onError),
    NO_STATUSES,
    "usePaymentStatuses",
  );
  return { statuses: data, isLoading };
}
