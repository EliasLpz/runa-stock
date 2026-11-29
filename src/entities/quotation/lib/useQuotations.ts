"use client";

import { useSubscription } from "@/shared/hooks/useSubscription";
import { subscribeQuotation, subscribeQuotations } from "../api/quotations";
import type { Quotation } from "../model/schema";

const NONE: Quotation[] = [];

/** Cotizaciones de una ubicación. `workspaceId` o `locationId` null = no leer. */
export function useQuotations(workspaceId: string | null, locationId: string | null) {
  const { data, isLoading, error } = useSubscription(
    workspaceId && locationId ? `workspaces/${workspaceId}/quotations?loc=${locationId}` : null,
    (onChange, onError) =>
      subscribeQuotations(workspaceId ?? "", locationId ?? "", onChange, onError),
    NONE,
    "useQuotations",
  );
  return { quotations: data, isLoading, error };
}

export function useQuotation(workspaceId: string | null, quotationId: string) {
  const { data, isLoading, error } = useSubscription<Quotation | null>(
    workspaceId ? `workspaces/${workspaceId}/quotations/${quotationId}` : null,
    (onChange, onError) => subscribeQuotation(workspaceId ?? "", quotationId, onChange, onError),
    null,
    "useQuotation",
  );
  return { quotation: data, isLoading, error };
}
