import { doc, onSnapshot } from "firebase/firestore";
import { firestore } from "@/shared/api/firebase";
import { parseStockAlertSettings, type StockAlertSettings } from "../model/low-stock";

/** Mínimos de existencia de una ubicación (Fase 24); los lee la gente de esa ubicación. */
export function subscribeStockAlertSettings(
  workspaceId: string,
  locationId: string,
  onChange: (settings: StockAlertSettings) => void,
  onError: (error: Error) => void,
): () => void {
  return onSnapshot(
    doc(firestore, "workspaces", workspaceId, "stockAlertSettings", locationId),
    (snapshot) => onChange(parseStockAlertSettings(snapshot.data())),
    onError,
  );
}
