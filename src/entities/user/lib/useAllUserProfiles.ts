"use client";

import { useEffect, useState } from "react";
import { logger } from "@/shared/lib/logger";
import { subscribeAllUserProfiles } from "../api/user-profile";
import type { UserProfile } from "../model/schema";

export function useAllUserProfiles() {
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    return subscribeAllUserProfiles(
      (next) => {
        setProfiles(next);
        setIsLoading(false);
      },
      (nextError) => {
        logger.firestoreError("useAllUserProfiles", nextError, { path: "users" });
        setError(nextError);
        setIsLoading(false);
      },
    );
  }, []);

  return { profiles, isLoading, error };
}
