"use client";

import { useQuery } from "@tanstack/react-query";
import { FEATURE_FLAGS_QUERY_KEY, getFeatureFlags } from "../api/feature-flags";
import { DEFAULT_FEATURE_FLAGS } from "../model/feature-flags";

/** Banderas globales con los defaults mientras carga. */
export function useFeatureFlags() {
  const { data, isLoading } = useQuery({
    queryKey: FEATURE_FLAGS_QUERY_KEY,
    queryFn: getFeatureFlags,
  });

  return { flags: data ?? DEFAULT_FEATURE_FLAGS, isLoading };
}
