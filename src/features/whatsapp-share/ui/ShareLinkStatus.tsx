"use client";

import { Check, Copy, Link2Off, MessageCircle } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { MESSAGE_KIND_LABELS, MESSAGE_KINDS, type MessageKind } from "@/entities/messaging";
import {
  lastShare,
  revokeShareToken,
  sharedDocPath,
  type SharedDocKind,
  type ShareLogEntry,
} from "@/entities/shared-doc";
import { useCurrentWorkspaceSlug } from "@/entities/session";
import { useOrigin } from "@/shared/hooks/useOrigin";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/shared/ui/alert-dialog";
import { Button } from "@/shared/ui/button";

function when(ms: number) {
  return new Date(ms).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" });
}

function kindLabel(kind: string): string {
  return (MESSAGE_KINDS as readonly string[]).includes(kind)
    ? MESSAGE_KIND_LABELS[kind as MessageKind].toLowerCase()
    : "mensaje";
}

/** "Último envío por WhatsApp" (D-20.6): dice que se abrió WhatsApp, no que llegó. */
export function LastShareNote({ log }: { log: ShareLogEntry[] }) {
  const last = lastShare(log);
  if (!last) return null;
  return (
    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <MessageCircle className="size-3.5 shrink-0" aria-hidden />
      Último envío por WhatsApp: {kindLabel(last.messageKind)}, {when(last.at)}
      {last.byName ? ` · ${last.byName}` : ""}
    </p>
  );
}

/**
 * Enlace público del documento en el detalle: el último envío, copiar el enlace (en computadora
 * es lo más rápido) y revocarlo con confirmación (admin de la ubicación, D-20.2).
 */
export function ShareLinkStatus({
  workspaceId,
  kind,
  docId,
  shareToken,
  log,
  canRevoke,
}: {
  workspaceId: string;
  kind: SharedDocKind;
  docId: string;
  shareToken: string | null;
  log: ShareLogEntry[];
  canRevoke: boolean;
}) {
  const origin = useOrigin();
  const slug = useCurrentWorkspaceSlug();
  const url = shareToken && origin && slug ? `${origin}${sharedDocPath(slug, shareToken)}` : null;
  const [copied, setCopied] = useState(false);
  const [revoking, setRevoking] = useState(false);

  async function copy() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("No se pudo copiar el enlace");
    }
  }

  async function revoke() {
    setRevoking(true);
    try {
      await revokeShareToken({ workspaceId, kind, docId });
      toast.success("Enlace revocado: el que ya mandaste deja de abrir");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo revocar el enlace");
    } finally {
      setRevoking(false);
    }
  }

  if (!url && log.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      <LastShareNote log={log} />
      {url && (
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" size="sm" onClick={() => void copy()}>
            {copied ? <Check /> : <Copy />}
            {copied ? "Copiado" : "Copiar enlace"}
          </Button>
          {canRevoke && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="ghost" size="sm" disabled={revoking}>
                  <Link2Off />
                  Revocar enlace
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>¿Revocar el enlace?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Quien ya lo tenga verá «no existe». El siguiente envío por WhatsApp lleva un
                    enlace nuevo.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <AlertDialogAction variant="destructive" onClick={() => void revoke()}>
                    Revocar
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>
      )}
    </div>
  );
}
