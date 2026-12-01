import type { PaymentDetailsFormInput } from "@/entities/payment-details";
import { authedFetch } from "@/shared/api/authed-fetch";

export function savePaymentDetails(
  workspaceId: string,
  locationId: string,
  details: PaymentDetailsFormInput,
) {
  return authedFetch<{ enabled: boolean }>("/api/payment-details", {
    method: "POST",
    body: JSON.stringify({ workspaceId, locationId, details }),
  });
}
