"use client";

import { useState } from "react";
import { toast } from "sonner";
import { parseAlertPrefs, type AlertPrefs } from "@/entities/inventory";
import { useCurrentUserId } from "@/entities/session";
import { useUserProfile } from "@/entities/user";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
import { Label } from "@/shared/ui/label";
import { Switch } from "@/shared/ui/switch";
import { saveAlertPrefs } from "../api/inventory";

/**
 * Qué avisos de existencia baja quiere quien está en sesión (Fase 24, D-24.6): push al momento y
 * el correo del día (éste sólo le llega al admin de la ubicación).
 */
export function LowStockAlertPrefs({ showEmail }: { showEmail: boolean }) {
  const uid = useCurrentUserId();
  const { profile } = useUserProfile(uid || null);
  const { isOffline } = useNetworkStatus();
  const saved = parseAlertPrefs(profile?.alertPrefs);
  const [pending, setPending] = useState<Partial<AlertPrefs>>({});
  const prefs = { ...saved, ...pending };

  async function change(key: keyof AlertPrefs, value: boolean) {
    setPending((current) => ({ ...current, [key]: value }));
    try {
      await saveAlertPrefs({ [key]: value });
    } catch (error) {
      setPending((current) => ({ ...current, [key]: !value }));
      toast.error(error instanceof Error ? error.message : "No se pudo guardar");
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border pt-3">
      <span className="text-xs text-muted-foreground">Avisarme:</span>
      <div className="flex items-center gap-2">
        <Switch
          id="low-stock-push"
          size="sm"
          checked={prefs.lowStockPush}
          disabled={isOffline || !profile}
          onCheckedChange={(value) => void change("lowStockPush", value)}
        />
        <Label htmlFor="low-stock-push" className="text-xs font-normal">
          Al momento (push)
        </Label>
      </div>
      {showEmail && (
        <div className="flex items-center gap-2">
          <Switch
            id="low-stock-email"
            size="sm"
            checked={prefs.lowStockEmail}
            disabled={isOffline || !profile}
            onCheckedChange={(value) => void change("lowStockEmail", value)}
          />
          <Label htmlFor="low-stock-email" className="text-xs font-normal">
            Correo cada mañana
          </Label>
        </div>
      )}
    </div>
  );
}
