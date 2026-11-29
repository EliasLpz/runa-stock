"use client";

import { FileDown, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type { Transfer } from "@/entities/transfer";
import { useCurrentWorkspaceId } from "@/entities/session";
import { Button } from "@/shared/ui/button";

/** Descarga la remisión en PDF (react-pdf se carga sólo al pedirla). */
export function RemisionButton({ transfer, from }: { transfer: Transfer; from: string }) {
  const workspaceId = useCurrentWorkspaceId();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="outline"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const { downloadRemision } = await import("../lib/remision-pdf");
          await downloadRemision(transfer, from, workspaceId);
        } catch {
          toast.error("No se pudo generar la remisión");
        } finally {
          setBusy(false);
        }
      }}
    >
      {busy ? <Loader2 className="animate-spin" /> : <FileDown />}
      Remisión PDF
    </Button>
  );
}
