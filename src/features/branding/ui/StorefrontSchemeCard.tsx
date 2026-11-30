"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  COLOR_SCHEME_LABELS,
  COLOR_SCHEMES,
  parseTheme,
  useWorkspace,
  workspaceLabelsSchema,
  type ColorScheme,
} from "@/entities/workspace";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
import { Label } from "@/shared/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { saveBrand } from "../api/branding";

/**
 * Esquema claro u oscuro de la tienda en línea (Ajustes 10): vivía en Marca y se movió a Tienda en
 * línea, donde se ajusta todo lo de la tienda. Es de toda la bodega (todas las tiendas lo usan),
 * así que sólo lo cambia el admin de la principal; el servidor (`/api/workspace/theme`) lo exige.
 * Se guarda al elegir, con el resto de la marca tal como está.
 */
export function StorefrontSchemeCard({ workspaceId }: { workspaceId: string }) {
  const { workspace, isLoading } = useWorkspace(workspaceId);
  const { isOffline } = useNetworkStatus();
  const [saving, setSaving] = useState<ColorScheme | null>(null);

  if (isLoading || !workspace) return null;
  const theme = parseTheme(workspace.theme);
  const labels = workspaceLabelsSchema.safeParse(workspace.settings.labels ?? {});
  const value = saving ?? theme.colorScheme;

  async function change(next: ColorScheme) {
    if (next === theme.colorScheme) return;
    setSaving(next);
    try {
      await saveBrand(
        workspaceId,
        { ...theme, colorScheme: next },
        labels.success ? labels.data : { branchSingular: null, branchPlural: null },
      );
      toast.success(`Tienda: ${COLOR_SCHEME_LABELS[next].toLowerCase()}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo guardar el esquema");
    } finally {
      setSaving(null);
    }
  }

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-col gap-1">
        <Label htmlFor="store-scheme" className="text-sm font-semibold text-foreground">
          Claro u oscuro
        </Label>
        <p className="max-w-xl text-sm text-muted-foreground">
          Cómo se ve la tienda en línea de la bodega y de todos los puntos. El panel respeta lo que
          elija cada quien en su teléfono.
        </p>
      </div>
      <div className="flex items-center gap-2">
        {saving && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-hidden />}
        <Select
          value={value}
          onValueChange={(next) => void change(next as ColorScheme)}
          disabled={saving !== null || isOffline}
        >
          <SelectTrigger id="store-scheme" className="w-full sm:w-56">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {COLOR_SCHEMES.map((option) => (
              <SelectItem key={option} value={option}>
                {COLOR_SCHEME_LABELS[option]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </section>
  );
}
