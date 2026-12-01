import { createWorkspaceSubcollectionApi } from "@/shared/api/firestore";
import {
  parsePaymentDetails,
  parsePaymentStatus,
  type PaymentDetails,
  type PaymentStatus,
} from "../model/schema";

const detailsApi = createWorkspaceSubcollectionApi<Record<string, unknown>>("paymentDetails");
const statusApi = createWorkspaceSubcollectionApi<Record<string, unknown>>("paymentStatus");

/** Sólo la gente de esa ubicación puede leerlos (la regla deja fuera al dueño en un punto). */
export function subscribePaymentDetails(
  workspaceId: string,
  locationId: string,
  onChange: (details: PaymentDetails | null) => void,
  onError: (error: Error) => void,
): () => void {
  return detailsApi.subscribeDoc(
    workspaceId,
    locationId,
    (item) => onChange(parsePaymentDetails(locationId, item)),
    onError,
  );
}

/** "Datos de pago: sí/no" (D-17.3): lo lee cualquiera con acceso a la ubicación. */
export function subscribePaymentStatus(
  workspaceId: string,
  locationId: string,
  onChange: (status: PaymentStatus | null) => void,
  onError: (error: Error) => void,
): () => void {
  return statusApi.subscribeDoc(
    workspaceId,
    locationId,
    (item) => onChange(parsePaymentStatus(item)),
    onError,
  );
}
