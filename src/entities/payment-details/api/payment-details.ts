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

/**
 * Todos los "sí/no" de la bodega (D-P7: el dueño ve en Puntos qué ubicación publica datos o cobra
 * en línea). Sólo el dueño puede listar la colección entera: la regla pide acceso a cada ubicación.
 */
export function subscribePaymentStatuses(
  workspaceId: string,
  onChange: (statuses: Record<string, PaymentStatus>) => void,
  onError: (error: Error) => void,
): () => void {
  return statusApi.subscribe(
    workspaceId,
    (items) => {
      const out: Record<string, PaymentStatus> = {};
      for (const item of items) {
        const status = parsePaymentStatus(item);
        if (status) out[item.id] = status;
      }
      onChange(out);
    },
    onError,
  );
}
