"use client";

import { SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  FEATURE_FLAG_META,
  globalFlagState,
  isPilotableFlag,
  overrideState,
  resolveFeatureFlags,
  useFeatureFlags,
  WORKSPACE_FLAG_KEYS,
  type FlagSource,
  type WorkspaceFlagKey,
} from "@/entities/feature-flags";
import type { Workspace } from "@/entities/workspace";
import { logger } from "@/shared/lib/logger";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/shared/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { saveWorkspaceOverrides } from "../api/workspace-overrides";

const onOff = (value: boolean) => (value ? "encendido" : "apagado");

const SOURCE_TOAST: Record<FlagSource, string> = {
  inherited: "como la global",
  pilot: "en piloto",
  off: "apagado en esta bodega",
};

/**
 * Banderas de una bodega (Fase 15, D-15.4): cada módulo hereda la global o se apaga sólo para esta
 * bodega; el apagado global gana siempre. Las que admiten piloto (D-18.1) suman "Piloto": la
 * bodega la tiene mientras la global esté en "Sólo piloto". Se guarda al instante y el servidor lo
 * respeta (`assertFeatureEnabled` con los ajustes de la bodega).
 */
export function WorkspaceFlagsDialog({ workspace }: { workspace: Workspace }) {
  const { flags: global } = useFeatureFlags();
  const [saving, setSaving] = useState<WorkspaceFlagKey | null>(null);
  const overrides = workspace.featureOverrides;
  const pilots = workspace.featurePilots;
  const effective = resolveFeatureFlags(global, workspace);
  const custom = WORKSPACE_FLAG_KEYS.filter(
    (key) => overrideState(overrides, key, pilots) !== "inherited",
  ).length;

  async function change(key: WorkspaceFlagKey, next: FlagSource) {
    setSaving(key);
    try {
      await saveWorkspaceOverrides(
        workspace.workspaceId,
        { [key]: next === "off" ? false : null },
        isPilotableFlag(key) ? { [key]: next === "pilot" } : undefined,
      );
      toast.success(`${FEATURE_FLAG_META[key].label}: ${SOURCE_TOAST[next]}`);
    } catch (error) {
      logger.actionError("WorkspaceFlagsDialog.change", error, { key });
      toast.error(error instanceof Error ? error.message : "No se pudo guardar la bandera");
    } finally {
      setSaving(null);
    }
  }

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button size="sm" variant="ghost">
          <SlidersHorizontal />
          Módulos
          {custom > 0 && <span className="font-mono text-xs">({custom})</span>}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Módulos de {workspace.name}</DialogTitle>
          <DialogDescription>
            Cada módulo sigue la bandera global o se apaga sólo para esta bodega. Un módulo apagado
            en la global queda apagado en todas, también en el servidor.
          </DialogDescription>
        </DialogHeader>
        <ul className="flex flex-col gap-2">
          {WORKSPACE_FLAG_KEYS.map((key) => {
            const meta = FEATURE_FLAG_META[key];
            const state = overrideState(overrides, key, pilots);
            const pilotable = isPilotableFlag(key);
            const globalLabel = pilotable
              ? { off: "apagado", pilot: "sólo piloto", on: "encendido" }[
                  globalFlagState(global, key)
                ]
              : onOff(global[key]);
            return (
              <li
                key={key}
                className="flex flex-col gap-2 rounded-lg border border-border bg-card p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="flex items-center gap-2 text-sm font-medium text-foreground">
                    {meta.label}
                    <Badge variant={effective[key] ? "outline" : "secondary"}>
                      {effective[key] ? "Encendido" : "Apagado"}
                    </Badge>
                  </span>
                  <span className="text-xs text-muted-foreground">Global: {globalLabel}</span>
                </div>
                <Select
                  value={state}
                  disabled={saving !== null}
                  onValueChange={(next) => void change(key, next as FlagSource)}
                >
                  <SelectTrigger className="w-full sm:w-44" aria-label={meta.label}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="inherited">Como la global</SelectItem>
                    {pilotable && <SelectItem value="pilot">Piloto</SelectItem>}
                    <SelectItem value="off">Apagado</SelectItem>
                  </SelectContent>
                </Select>
              </li>
            );
          })}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
