"use client";

import { useEffect, useState } from "react";
import { logger } from "@/shared/lib/logger";
import { subscribeAllWorkspaces } from "../api/workspace";
import type { Workspace } from "../model/schema";

export function useAllWorkspaces() {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    return subscribeAllWorkspaces(
      (next) => {
        setWorkspaces(next);
        setIsLoading(false);
      },
      (nextError) => {
        logger.firestoreError("useAllWorkspaces", nextError, { path: "workspaces" });
        setError(nextError);
        setIsLoading(false);
      },
    );
  }, []);

  return { workspaces, isLoading, error };
}
