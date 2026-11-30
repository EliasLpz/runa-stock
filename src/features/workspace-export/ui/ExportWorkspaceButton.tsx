"use client";

import { Download, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { authedFetch } from "@/shared/api/authed-fetch";
import { Button } from "@/shared/ui/button";

/** "runa-stock-cdr-2026-11-30.json": se reconoce en Descargas de quién y de cuándo es. */
function fileName(slug: string): string {
  const today = new Date().toLocaleDateString("sv-SE");
  return `runa-stock-${slug}-${today}.json`;
}

/**
 * Descarga toda la bodega en JSON (Ajustes 9). El servidor decide quién puede
 * (`/api/workspace/export`); el botón sólo pide, arma el archivo y lo baja.
 */
export function ExportWorkspaceButton({
  workspaceId,
  slug,
  label = "Exportar toda la bodega",
  variant = "outline",
  size = "default",
}: {
  workspaceId: string;
  slug: string;
  label?: string;
  variant?: "outline" | "ghost";
  size?: "default" | "sm";
}) {
  const [busy, setBusy] = useState(false);

  async function download() {
    setBusy(true);
    try {
      const data = await authedFetch(
        `/api/workspace/export?workspaceId=${encodeURIComponent(workspaceId)}`,
      );
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName(slug);
      link.click();
      URL.revokeObjectURL(url);
      toast.success("Listo: el archivo está en tus descargas.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo exportar la bodega");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button type="button" variant={variant} size={size} disabled={busy} onClick={download}>
      {busy ? <Loader2 className="animate-spin" /> : <Download />}
      {busy ? "Armando el archivo…" : label}
    </Button>
  );
}
