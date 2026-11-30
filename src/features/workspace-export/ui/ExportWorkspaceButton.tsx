"use client";

import { Download, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { authedFetch } from "@/shared/api/authed-fetch";
import { downloadJson, exportFileName } from "@/shared/lib/download-json";
import { Button } from "@/shared/ui/button";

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
      downloadJson(data, exportFileName(slug));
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
