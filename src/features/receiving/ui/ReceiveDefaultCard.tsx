"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  CONDITION_HINTS,
  CONDITION_LABELS,
  RECEIVE_DEFAULT_OPTIONS,
  useReceiveDefault,
  type ReceiveDefault,
} from "@/entities/inventory";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
import { Label } from "@/shared/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { saveReceiveDefault } from "../api/receive-default";

/**
 * Con qué entra lo que recibes (Fase 26, D-26.3): quien vende nuevo no tiene que cambiar "Bueno"
 * por "Nuevo" en cada pieza. Sólo es el valor que se propone al contar, clasificar y dar entrada;
 * cada pieza se puede cambiar ahí mismo. Se guarda al elegir.
 */
export function ReceiveDefaultCard({ workspaceId }: { workspaceId: string }) {
  const current = useReceiveDefault(workspaceId);
  const { isOffline } = useNetworkStatus();
  const [saving, setSaving] = useState<ReceiveDefault | null>(null);
  const value = saving ?? current;

  async function change(next: ReceiveDefault) {
    if (next === current) return;
    setSaving(next);
    try {
      await saveReceiveDefault(workspaceId, next);
      toast.success(`Lo que recibas entra como ${CONDITION_LABELS[next].toLowerCase()}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo guardar");
    } finally {
      setSaving(null);
    }
  }

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-col gap-1">
        <Label htmlFor="receive-default" className="text-sm font-semibold text-foreground">
          Lo que recibes entra como
        </Label>
        <p className="max-w-xl text-sm text-muted-foreground">
          Si vendes mercancía nueva, elige Nuevo y ya no tienes que cambiarlo pieza por pieza al
          recibir. Lo usado que funciona va como Bueno. Siempre puedes cambiarlo en cada pieza.
        </p>
      </div>
      <div className="flex items-center gap-2">
        {saving && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-hidden />}
        <Select
          value={value}
          onValueChange={(next) => void change(next as ReceiveDefault)}
          disabled={saving !== null || isOffline}
        >
          <SelectTrigger id="receive-default" className="w-full sm:w-56">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {RECEIVE_DEFAULT_OPTIONS.map((option) => (
              <SelectItem key={option} value={option}>
                {CONDITION_LABELS[option]} · {CONDITION_HINTS[option].toLowerCase()}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </section>
  );
}
