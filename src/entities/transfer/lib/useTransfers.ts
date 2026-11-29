"use client";

import { useSubscription } from "@/shared/hooks/useSubscription";
import { subscribeBranchPrices, subscribeTransfer, subscribeTransfers } from "../api/transfers";
import type { Transfer } from "../model/schema";

const NONE: Transfer[] = [];
const NO_PRICES: Record<string, number> = {};

/** Asignaciones: `toLocationId === null` = todas (principal). `workspaceId` null = no leer. */
export function useTransfers(workspaceId: string | null, toLocationId: string | null) {
  const { data, isLoading, error } = useSubscription(
    workspaceId ? `workspaces/${workspaceId}/transfers?to=${toLocationId ?? "*"}` : null,
    (onChange, onError) => subscribeTransfers(workspaceId ?? "", toLocationId, onChange, onError),
    NONE,
    "useTransfers",
  );
  return { transfers: data, isLoading, error };
}

export function useTransfer(workspaceId: string | null, transferId: string) {
  const { data, isLoading, error } = useSubscription<Transfer | null>(
    workspaceId ? `workspaces/${workspaceId}/transfers/${transferId}` : null,
    (onChange, onError) => subscribeTransfer(workspaceId ?? "", transferId, onChange, onError),
    null,
    "useTransfer",
  );
  return { transfer: data, isLoading, error };
}

export function useBranchPrices(workspaceId: string | null, branchId: string | null) {
  const { data } = useSubscription(
    workspaceId && branchId ? `workspaces/${workspaceId}/branchPrices?b=${branchId}` : null,
    (onChange, onError) =>
      subscribeBranchPrices(workspaceId ?? "", branchId ?? "", onChange, onError),
    NO_PRICES,
    "useBranchPrices",
  );
  return data;
}
