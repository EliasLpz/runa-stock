import { authedFetch } from "@/shared/api/authed-fetch";
import type { EntryLinePayload } from "../model/entry";

export type EntryResponse = { orderId: string; folio: string; pieces: number; warnings: string[] };

/** Entrada de inventario directa a la principal, sin orden de compra (Ajustes 2). */
export function createInventoryEntry(input: {
  workspaceId: string;
  lines: EntryLinePayload[];
  notes: string;
}): Promise<EntryResponse> {
  return authedFetch<EntryResponse>("/api/inventory/entry", {
    method: "POST",
    body: JSON.stringify(input),
  });
}
