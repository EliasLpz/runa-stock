import { limit, orderBy, where } from "firebase/firestore";
import { createWorkspaceSubcollectionApi } from "@/shared/api/firestore";
import {
  paymentSettlementSchema,
  settlementRunSchema,
  type PaymentSettlement,
  type SettlementRun,
} from "../model/settlement";

const runsApi = createWorkspaceSubcollectionApi<Record<string, unknown>>("paymentSettlementRuns");
const settlementsApi =
  createWorkspaceSubcollectionApi<Record<string, unknown>>("paymentSettlements");

/** Tope de renglones que se enseñan de un periodo (90 días de un punto caben de sobra). */
export const SETTLEMENT_ROWS_LIMIT = 1000;

/** El último reporte de liberaciones pedido en la ubicación (Fase 22); sólo su admin lo lee. */
export function subscribeSettlementRun(
  workspaceId: string,
  locationId: string,
  onChange: (run: SettlementRun | null) => void,
  onError: (error: Error) => void,
): () => void {
  return runsApi.subscribeDoc(
    workspaceId,
    locationId,
    (item) => {
      const parsed = item ? settlementRunSchema.safeParse({ ...item, locationId }) : null;
      onChange(parsed?.success ? parsed.data : null);
    },
    onError,
  );
}

/** Los renglones liberados de la ubicación entre dos fechas, del más reciente al más viejo. */
export function subscribeSettlements(
  workspaceId: string,
  locationId: string,
  range: { beginDate: number; endDate: number },
  onChange: (rows: PaymentSettlement[]) => void,
  onError: (error: Error) => void,
): () => void {
  return settlementsApi.subscribe(
    workspaceId,
    (items) =>
      onChange(
        items.flatMap((item) => {
          const parsed = paymentSettlementSchema.safeParse(item);
          return parsed.success ? [parsed.data] : [];
        }),
      ),
    onError,
    where("locationId", "==", locationId),
    where("releasedAt", ">=", range.beginDate),
    where("releasedAt", "<=", range.endDate),
    orderBy("releasedAt", "desc"),
    limit(SETTLEMENT_ROWS_LIMIT),
  );
}
