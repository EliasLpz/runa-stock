"use client";

import { useSubscription } from "@/shared/hooks/useSubscription";
import {
  subscribeLocationContact,
  subscribePdfConditions,
  subscribePdfSettings,
} from "../api/pdf-settings";
import { DEFAULT_PDF_SETTINGS, type PdfCondition, type PdfLocationContact } from "../model/schema";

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

/** Datos de contacto propios de un punto (1.1.6); `null` si no tiene o si es la principal. */
export function useLocationContact(workspaceId: string | null, locationId: string | null) {
  const key =
    workspaceId && locationId && locationId !== "main"
      ? `workspaces/${workspaceId}/pdfSettings/${locationId}`
      : null;
  const { data, isLoading } = useSubscription<PdfLocationContact | null>(
    key,
    (onChange, onError) =>
      subscribeLocationContact(workspaceId ?? "", locationId ?? "", onChange, onError),
    null,
    "useLocationContact",
  );
  return { contact: data, isLoading };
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
