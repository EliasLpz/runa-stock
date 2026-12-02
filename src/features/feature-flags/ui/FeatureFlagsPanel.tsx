"use client";

import { FlaskConical, Loader2, Plus, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  FEATURE_FLAG_KEYS,
  FEATURE_FLAG_META,
  globalFlagPatch,
  globalFlagState,
  isPilotableFlag,
  updateFeatureFlags,
  useFeatureFlags,
  type FeatureFlagKey,
  type GlobalFlagState,
  type PilotableFlagKey,
} from "@/entities/feature-flags";
import { useAllWorkspaces } from "@/entities/workspace";
import { logger } from "@/shared/lib/logger";
import { Button } from "@/shared/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { Skeleton } from "@/shared/ui/skeleton";
import { Switch } from "@/shared/ui/switch";
import { saveWorkspaceOverrides } from "../api/workspace-overrides";

const STATE_LABELS: Record<GlobalFlagState, string> = {
  off: "Apagado",
  pilot: "Sólo piloto",
  on: "Encendido",
};

/**
 * Interruptores globales de `appConfig/featureFlags` (sólo super admin; lo exige
 * `firestore.rules`). Cada cambio se guarda al instante. Los módulos apagados también se apagan en
 * servidor (`assertFeatureEnabled`), no sólo en la UI. Los que admiten piloto (Fase 18, D-18.1)
 * tienen tres estados y su lista de bodegas piloto.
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

  async function handleState(key: PilotableFlagKey, state: GlobalFlagState) {
    setSavingKey(key);
    try {
      await updateFeatureFlags({ ...flags, ...globalFlagPatch(key, state) });
      toast.success(`${FEATURE_FLAG_META[key].label}: ${STATE_LABELS[state].toLowerCase()}`);
    } catch (error) {
      logger.actionError("FeatureFlagsPanel.handleState", error, { key, state });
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
        if (isPilotableFlag(key)) {
          const state = globalFlagState(flags, key);
          return (
            <li
              key={key}
              className="flex flex-col gap-3 rounded-lg border border-border bg-card px-4 py-3.5"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="text-sm font-medium text-foreground">{meta.label}</span>
                  <p className="text-xs text-muted-foreground">{meta.description}</p>
                </div>
                <Select
                  value={state}
                  disabled={savingKey !== null}
                  onValueChange={(next) => void handleState(key, next as GlobalFlagState)}
                >
                  <SelectTrigger className="w-full shrink-0 sm:w-40" aria-label={meta.label}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="off">{STATE_LABELS.off}</SelectItem>
                    <SelectItem value="pilot">{STATE_LABELS.pilot}</SelectItem>
                    <SelectItem value="on">{STATE_LABELS.on}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <PilotWorkspaces flag={key} state={state} />
            </li>
          );
        }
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

/** "Bodegas en piloto": quiénes la tienen con la bandera en "Sólo piloto" (D-18.1). */
function PilotWorkspaces({ flag, state }: { flag: PilotableFlagKey; state: GlobalFlagState }) {
  const { workspaces } = useAllWorkspaces();
  const [busy, setBusy] = useState<string | null>(null);
  const [adding, setAdding] = useState("");
  const pilots = workspaces.filter((workspace) => workspace.featurePilots.includes(flag));
  const candidates = workspaces
    .filter((workspace) => !workspace.featurePilots.includes(flag))
    .sort((a, b) => a.name.localeCompare(b.name, "es"));

  async function setPilot(workspaceId: string, name: string, on: boolean) {
    setBusy(workspaceId);
    try {
      await saveWorkspaceOverrides(workspaceId, {}, { [flag]: on });
      toast.success(on ? `${name} entra al piloto` : `${name} sale del piloto`);
      if (on) setAdding("");
    } catch (error) {
      logger.actionError("PilotWorkspaces.setPilot", error, { workspaceId, flag });
      toast.error(error instanceof Error ? error.message : "No se pudo guardar el piloto");
    } finally {
      setBusy(null);
    }
  }

  const note =
    state === "pilot"
      ? "Sólo estas bodegas lo tienen."
      : state === "on"
        ? "Está encendido para todas: la lista no cambia nada mientras siga así."
        : "Está apagado para todas, también para estas bodegas.";

  return (
    <div className="flex flex-col gap-2 rounded-md bg-muted px-3 py-2.5">
      <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
        <FlaskConical className="size-3.5" aria-hidden />
        Bodegas en piloto
        <span className="font-mono text-muted-foreground">({pilots.length})</span>
      </div>
      <p className="text-xs text-muted-foreground">{note}</p>
      {pilots.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {pilots.map((workspace) => (
            <li
              key={workspace.workspaceId}
              className="flex items-center gap-1 rounded-full border border-border bg-card py-0.5 pr-0.5 pl-2.5 text-xs text-foreground"
            >
              {workspace.name}
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="size-6 rounded-full"
                disabled={busy !== null}
                aria-label={`Quitar ${workspace.name} del piloto`}
                onClick={() => void setPilot(workspace.workspaceId, workspace.name, false)}
              >
                {busy === workspace.workspaceId ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <X className="size-3.5" />
                )}
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Select value={adding} onValueChange={setAdding} disabled={busy !== null}>
          <SelectTrigger className="w-full bg-card sm:w-64" aria-label="Bodega para el piloto">
            <SelectValue placeholder="Elige una bodega" />
          </SelectTrigger>
          <SelectContent>
            {candidates.map((workspace) => (
              <SelectItem key={workspace.workspaceId} value={workspace.workspaceId}>
                {workspace.name} · {workspace.username}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!adding || busy !== null}
          onClick={() => {
            const workspace = candidates.find((item) => item.workspaceId === adding);
            if (workspace) void setPilot(workspace.workspaceId, workspace.name, true);
          }}
        >
          {busy === adding && adding ? <Loader2 className="animate-spin" /> : <Plus />}
          Agregar al piloto
        </Button>
      </div>
    </div>
  );
}
