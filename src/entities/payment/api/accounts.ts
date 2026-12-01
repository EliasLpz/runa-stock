import { createWorkspaceSubcollectionApi } from "@/shared/api/firestore";
import { parsePaymentAccount, type PaymentAccount } from "../model/account";

const accountsApi = createWorkspaceSubcollectionApi<Record<string, unknown>>("paymentAccounts");

/** Sólo el admin de esa ubicación puede leerla (D-P3); el dueño en un punto, no. */
export function subscribePaymentAccount(
  workspaceId: string,
  locationId: string,
  onChange: (account: PaymentAccount | null) => void,
  onError: (error: Error) => void,
): () => void {
  return accountsApi.subscribeDoc(
    workspaceId,
    locationId,
    (item) => onChange(parsePaymentAccount(locationId, item)),
    onError,
  );
}
