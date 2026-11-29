"use client";

import { useEffect, useState } from "react";
import { logger } from "@/shared/lib/logger";
import { useSubscription } from "@/shared/hooks/useSubscription";
import { subscribeDomains, subscribeWorkspaceDomains } from "../api/domains";
import type { Domain } from "../model/schema";

export function useDomains() {
  const [domains, setDomains] = useState<Domain[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    return subscribeDomains(
      (next) => {
        setDomains(next);
        setIsLoading(false);
      },
      (nextError) => {
        logger.firestoreError("useDomains", nextError, { path: "domains" });
        setError(nextError);
        setIsLoading(false);
      },
    );
  }, []);

  return { domains, isLoading, error };
}

const NO_HOSTS: string[] = [];

/** Dominios propios activos de la bodega (`null` = no consultar). */
export function useWorkspaceDomains(workspaceId: string | null) {
  const { data } = useSubscription(
    workspaceId ? `domains?workspace=${workspaceId}` : null,
    (onChange, onError) => subscribeWorkspaceDomains(workspaceId ?? "", onChange, onError),
    NO_HOSTS,
    "useWorkspaceDomains",
  );
  return data;
}
