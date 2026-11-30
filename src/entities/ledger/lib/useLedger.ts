"use client";

import { useSubscription } from "@/shared/hooks/useSubscription";
import { subscribeBalance, subscribeBalances, subscribeLedger } from "../api/ledger";
import type { BranchBalance, LedgerEntry } from "../model/schema";

const NO_ENTRIES: LedgerEntry[] = [];
const NO_BALANCES: BranchBalance[] = [];

/** `branchId` null = todo el libro (principal). `workspaceId` null = no leer. */
export function useLedger(workspaceId: string | null, branchId: string | null) {
  const { data, isLoading, error } = useSubscription(
    workspaceId ? `workspaces/${workspaceId}/branchLedger?b=${branchId ?? "*"}` : null,
    (onChange, onError) => subscribeLedger(workspaceId ?? "", branchId, onChange, onError),
    NO_ENTRIES,
    "useLedger",
  );
  return { entries: data, isLoading, error };
}

export function useBalances(workspaceId: string | null) {
  const { data, isLoading } = useSubscription(
    workspaceId ? `workspaces/${workspaceId}/branchBalances` : null,
    (onChange, onError) => subscribeBalances(workspaceId ?? "", onChange, onError),
    NO_BALANCES,
    "useBalances",
  );
  return { balances: data, isLoading };
}

export function useBalance(workspaceId: string | null, branchId: string) {
  const { data } = useSubscription<BranchBalance | null>(
    workspaceId ? `workspaces/${workspaceId}/branchBalances/${branchId}` : null,
    (onChange, onError) => subscribeBalance(workspaceId ?? "", branchId, onChange, onError),
    null,
    "useBalance",
  );
  return data;
}
