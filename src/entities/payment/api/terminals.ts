import { createWorkspaceSubcollectionApi } from "@/shared/api/firestore";
import { parsePaymentTerminal, type PaymentTerminal } from "../model/terminal";

const terminalsApi = createWorkspaceSubcollectionApi<Record<string, unknown>>("paymentTerminals");

/** La terminal Point Smart ligada a la ubicación (Fase 21); la lee su gente. */
export function subscribePaymentTerminal(
  workspaceId: string,
  locationId: string,
  onChange: (terminal: PaymentTerminal | null) => void,
  onError: (error: Error) => void,
): () => void {
  return terminalsApi.subscribeDoc(
    workspaceId,
    locationId,
    (item) => onChange(parsePaymentTerminal(locationId, item)),
    onError,
  );
}
