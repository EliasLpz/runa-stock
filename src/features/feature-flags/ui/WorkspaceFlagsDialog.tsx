"use client";

import { SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  FEATURE_FLAG_META,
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

/**
 * Banderas de una bodega (Fase 15, D-15.1): cada módulo hereda la global o queda fijo para esta
 * bodega. Se guarda al instante y el servidor lo respeta (`assertFeatureEnabled` con overrides).
 */
export function WorkspaceFlagsDialog({ workspace }: { workspace: Workspace }) {
  const { flags: global } = useFeatureFlags();
  const [saving, setSaving] = useState<WorkspaceFlagKey | null>(null);
  const overrides = workspace.featureOverrides;
  const effective = resolveFeatureFlags(global, overrides);
  const custom = WORKSPACE_FLAG_KEYS.filter((key) => overrides[key] !== undefined).length;

  async function change(key: WorkspaceFlagKey, next: FlagSource) {
    setSaving(key);
    try {
      await saveWorkspaceOverrides(workspace.workspaceId, {
        [key]: next === "inherited" ? null : next === "on",
      });
      toast.success(
        `${FEATURE_FLAG_META[key].label}: ${next === "inherited" ? "como la global" : onOff(next === "on")}`,
      );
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
            Cada módulo sigue la bandera global o queda fijo para esta bodega. Lo fijo gana sobre la
            global, también en el servidor.
          </DialogDescription>
        </DialogHeader>
        <ul className="flex flex-col gap-2">
          {WORKSPACE_FLAG_KEYS.map((key) => {
            const meta = FEATURE_FLAG_META[key];
            const state = overrideState(overrides, key);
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
                  <span className="text-xs text-muted-foreground">
                    Global: {onOff(global[key])}
                  </span>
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
                    <SelectItem value="on">Encendido</SelectItem>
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
