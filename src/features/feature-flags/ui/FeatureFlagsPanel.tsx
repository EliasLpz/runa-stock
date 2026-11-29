"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
  FEATURE_FLAG_KEYS,
  FEATURE_FLAG_META,
  updateFeatureFlags,
  useFeatureFlags,
  type FeatureFlagKey,
} from "@/entities/feature-flags";
import { logger } from "@/shared/lib/logger";
import { Skeleton } from "@/shared/ui/skeleton";
import { Switch } from "@/shared/ui/switch";

/**
 * Interruptores globales de `appConfig/featureFlags` (sólo super admin; lo exige
 * `firestore.rules`). Cada cambio se guarda al instante. Los módulos apagados también se apagan en
 * servidor (`assertFeatureEnabled`), no sólo en la UI.
 */
export function FeatureFlagsPanel() {
  const { flags, isLoading } = useFeatureFlags();
  const [savingKey, setSavingKey] = useState<FeatureFlagKey | null>(null);

  async function handleToggle(key: FeatureFlagKey, checked: boolean) {
    setSavingKey(key);
    try {
      await updateFeatureFlags({ ...flags, [key]: checked });
      toast.success(`${FEATURE_FLAG_META[key].label}: ${checked ? "encendido" : "apagado"}`);
    } catch (error) {
      logger.actionError("FeatureFlagsPanel.handleToggle", error, { key });
      toast.error("No se pudo guardar la bandera");
    } finally {
      setSavingKey(null);
    }
  }

  if (isLoading) {
    return (
      <div className="flex flex-col gap-2">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
      </div>
    );
  }

  return (
    <ul className="flex flex-col gap-2">
      {FEATURE_FLAG_KEYS.map((key) => {
        const meta = FEATURE_FLAG_META[key];
        return (
          <li
            key={key}
            className="flex items-start justify-between gap-4 rounded-lg border border-border bg-card px-4 py-3.5"
          >
            <div className="flex min-w-0 flex-col gap-1">
              <span className="text-sm font-medium text-foreground">{meta.label}</span>
              <p className="text-xs text-muted-foreground">{meta.description}</p>
            </div>
            <Switch
              checked={flags[key]}
              onCheckedChange={(checked) => handleToggle(key, checked)}
              disabled={savingKey !== null}
              aria-label={meta.label}
              className="shrink-0"
            />
          </li>
        );
      })}
    </ul>
  );
}
