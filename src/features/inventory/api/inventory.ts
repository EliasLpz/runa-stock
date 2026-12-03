import type { ReceiveCondition } from "@/entities/inventory";
import { authedFetch } from "@/shared/api/authed-fetch";
import { selectionToTarget, type PieceSelection } from "../model/target";

type Warnings = { warnings: string[] };

function post<T>(path: string, body: Record<string, unknown>) {
  return authedFetch<T>(path, { method: "POST", body: JSON.stringify(body) });
}

export function reclassifyPieces(input: {
  workspaceId: string;
  selection: PieceSelection;
  qty: number;
  toCondition: ReceiveCondition;
  reason: string | null;
}) {
  return post<Warnings & { moved: number }>("/api/inventory/reclassify", {
    workspaceId: input.workspaceId,
    target: selectionToTarget(input.selection, input.qty),
    toCondition: input.toCondition,
    reason: input.reason,
  });
}

export function writeOffPieces(input: {
  workspaceId: string;
  selection: PieceSelection;
  qty: number;
  reason: string;
}) {
  return post<Warnings & { removed: number }>("/api/inventory/write-off", {
    workspaceId: input.workspaceId,
    target: selectionToTarget(input.selection, input.qty),
    reason: input.reason,
  });
}

export function sendToRepair(input: {
  workspaceId: string;
  supplierId: string;
  target:
    | { kind: "unit"; unitId: string }
    | { kind: "quantity"; productId: string; condition: string; qty: number };
  expectedDays: number;
  notes: string | null;
}) {
  return post<Warnings & { repairId: string; folio: string }>("/api/inventory/repairs", input);
}

export function returnFromRepair(input: {
  workspaceId: string;
  repairId: string;
  outcome: "back" | "lost";
  resultCondition: ReceiveCondition | null;
  costCents: number | null;
  notes: string | null;
}) {
  const { repairId, ...body } = input;
  return post<Warnings>(`/api/inventory/repairs/${encodeURIComponent(repairId)}/return`, body);
}

export function setRepairCost(input: { workspaceId: string; repairId: string; costCents: number }) {
  return post<Warnings>(`/api/inventory/repairs/${encodeURIComponent(input.repairId)}/cost`, {
    workspaceId: input.workspaceId,
    costCents: input.costCents,
  });
}

/** Mínimo de existencias de un producto en la ubicación (Fase 24); `null` = el de siempre. */
export function saveLowStockMinimum(input: {
  workspaceId: string;
  locationId: string;
  productId: string;
  min: number | null;
}) {
  return post<{ ok: true }>("/api/inventory/minimums", input);
}

/** Qué avisos de existencia baja quiere quien está en sesión (Fase 24). */
export function saveAlertPrefs(prefs: { lowStockPush?: boolean; lowStockEmail?: boolean }) {
  return post<{ ok: true }>("/api/account/alert-prefs", prefs);
}
