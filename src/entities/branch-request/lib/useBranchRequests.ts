"use client";

import { useSubscription } from "@/shared/hooks/useSubscription";
import { subscribeBranchRequest, subscribeBranchRequests } from "../api/requests";
import type { BranchRequest } from "../model/schema";

const NONE: BranchRequest[] = [];

/** Solicitudes de un punto; `branchId` null = todas (principal). `workspaceId` null = no leer. */
export function useBranchRequests(workspaceId: string | null, branchId: string | null) {
  const { data, isLoading, error } = useSubscription(
    workspaceId ? `workspaces/${workspaceId}/branchRequests?branch=${branchId ?? "*"}` : null,
    (onChange, onError) => subscribeBranchRequests(workspaceId ?? "", branchId, onChange, onError),
    NONE,
    "useBranchRequests",
  );
  return { requests: data, isLoading, error };
}

export function useBranchRequest(workspaceId: string | null, requestId: string | null) {
  const { data, isLoading } = useSubscription<BranchRequest | null>(
    workspaceId && requestId ? `workspaces/${workspaceId}/branchRequests/${requestId}` : null,
    (onChange, onError) =>
      subscribeBranchRequest(workspaceId ?? "", requestId ?? "", onChange, onError),
    null,
    "useBranchRequest",
  );
  return { request: data, isLoading };
}
