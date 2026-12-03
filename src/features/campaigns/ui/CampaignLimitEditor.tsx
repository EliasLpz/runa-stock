"use client";

import { Loader2, Megaphone } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { CAMPAIGN_LIMIT_MAX } from "@/entities/campaign";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/shared/ui/popover";
import { setCampaignLimit } from "../api/campaigns";

/**
 * Tope mensual de correos de campaña de una bodega (Fase 25, D-25.5), en Super admin → Bodegas.
 * En 0 las campañas de esa bodega están apagadas.
 */
export function CampaignLimitEditor({
  workspaceId,
  limit,
}: {
  workspaceId: string;
  limit: number;
}) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(String(limit));
  const [busy, setBusy] = useState(false);
  const parsed = Number(value);
  const valid = value.trim() !== "" && Number.isInteger(parsed) && parsed >= 0;

  async function save() {
    if (!valid) return;
    setBusy(true);
    try {
      await setCampaignLimit(workspaceId, Math.min(parsed, CAMPAIGN_LIMIT_MAX));
      toast.success(parsed === 0 ? "Campañas apagadas" : `Tope: ${parsed} correos al mes`);
      setOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo guardar");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setValue(String(limit));
      }}
    >
      <PopoverTrigger asChild>
        <Button size="sm" variant="ghost" title="Correos de campaña al mes">
          <Megaphone />
          <span className="font-mono">{limit > 0 ? limit : "Off"}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="flex w-64 flex-col gap-2">
        <Label htmlFor={`campaign-limit-${workspaceId}`}>Correos de campaña al mes</Label>
        <Input
          id={`campaign-limit-${workspaceId}`}
          inputMode="numeric"
          className="font-mono"
          value={value}
          onChange={(event) => setValue(event.target.value.replace(/\D/g, ""))}
        />
        <p className="text-xs text-muted-foreground">
          En 0 la bodega no puede mandar campañas. Recuerda que Resend se comparte con todas.
        </p>
        <Button size="sm" disabled={!valid || busy} onClick={() => void save()}>
          {busy && <Loader2 className="animate-spin" />}
          Guardar
        </Button>
      </PopoverContent>
    </Popover>
  );
}
