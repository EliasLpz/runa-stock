"use client";

import { useSubscription } from "@/shared/hooks/useSubscription";
import { subscribePdfConditions, subscribePdfSettings } from "../api/pdf-settings";
import { DEFAULT_PDF_SETTINGS, type PdfCondition } from "../model/schema";

const NO_CONDITIONS: PdfCondition[] = [];

export function usePdfSettings(workspaceId: string | null) {
  const { data, isLoading } = useSubscription(
    workspaceId ? `workspaces/${workspaceId}/pdfSettings` : null,
    (onChange, onError) => subscribePdfSettings(workspaceId ?? "", onChange, onError),
    DEFAULT_PDF_SETTINGS,
    "usePdfSettings",
  );
  return { settings: data, isLoading };
}

export function usePdfConditions(workspaceId: string | null) {
  const { data, isLoading } = useSubscription(
    workspaceId ? `workspaces/${workspaceId}/pdfConditions` : null,
    (onChange, onError) => subscribePdfConditions(workspaceId ?? "", onChange, onError),
    NO_CONDITIONS,
    "usePdfConditions",
  );
  return { conditions: data, isLoading };
}
