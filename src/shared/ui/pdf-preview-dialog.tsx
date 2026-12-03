"use client";

import { Download, ExternalLink, FileText, Info, Loader2, Share2 } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { logger } from "@/shared/lib/logger";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/shared/ui/responsive-dialog";

type PdfPreviewDialogProps = {
  trigger: ReactNode;
  /** "Cotización C-0012": título del diálogo y del archivo al compartir. */
  title: string;
  /** Nombre del archivo, con `.pdf`. */
  fileName: string;
  description?: string;
  /** Arma el PDF (react-pdf se carga dentro, con `import()`, sólo al abrir). */
  build: () => Promise<Blob>;
  /**
   * El documento también sale por WhatsApp con su enlace (Fase 20): el aviso de computadora lo
   * recuerda como la salida más corta.
   */
  linkHint?: boolean;
};

/**
 * Vista previa de un PDF antes de mandarlo (Ajustes 8, `QuotationPdfPreviewDialog` de Runa Forge):
 * se genera al abrir, se ve en la página y desde ahí se comparte (hoja nativa del teléfono, con
 * WhatsApp) o se descarga. Antes había que descargarlo para poder verlo.
 *
 * En el teléfono algunos navegadores no pintan un PDF dentro de la página; para eso está "Abrir",
 * que lo enseña en una pestaña con el visor del sistema.
 */
export function PdfPreviewDialog({
  trigger,
  title,
  fileName,
  description,
  build,
  linkHint = false,
}: PdfPreviewDialogProps) {
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<{ blob: Blob; url: string } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let created: string | null = null;
    void (async () => {
      try {
        const blob = await build();
        if (cancelled) return;
        created = URL.createObjectURL(blob);
        setResult({ blob, url: created });
      } catch (error) {
        logger.actionError("PdfPreviewDialog.generate", error);
        if (!cancelled) {
          setFailed(true);
          toast.error("No se pudo generar el PDF");
        }
      }
    })();
    return () => {
      cancelled = true;
      if (created) URL.revokeObjectURL(created);
      setResult(null);
      setFailed(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- se genera al abrir, no ante cada render de quien lo usa.
  }, [open]);

  // Fase 20 (D-20.7): "Compartir" sólo donde el navegador manda archivos (casi siempre el
  // teléfono). Donde no, se avisa cómo hacerlo; nada se bloquea.
  const canShare = useMemo(() => {
    if (!result || typeof navigator === "undefined" || typeof navigator.share !== "function") {
      return false;
    }
    if (typeof navigator.canShare !== "function") return true;
    try {
      const file = new File([result.blob], fileName, { type: "application/pdf" });
      return navigator.canShare({ files: [file] });
    } catch {
      return false;
    }
  }, [result, fileName]);

  async function share() {
    if (!result) return;
    const file = new File([result.blob], fileName, { type: "application/pdf" });
    try {
      if (navigator.canShare && !navigator.canShare({ files: [file] })) {
        toast.error("Tu navegador no deja compartir este archivo; descárgalo");
        return;
      }
      await navigator.share({ files: [file], title });
    } catch (error) {
      // Cerrar la hoja de compartir no es un error.
      logger.ignored("PdfPreviewDialog.share", error, "share nativo cancelado");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="size-4 text-primary-text" aria-hidden />
            {title}
          </DialogTitle>
          <DialogDescription>
            {description ?? "Revísalo antes de mandarlo: lo puedes compartir o descargar."}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <div className="flex h-[65svh] items-center justify-center overflow-hidden rounded-lg border border-border bg-muted">
            {failed ? (
              <p className="px-6 text-center text-sm text-destructive">
                No se pudo generar el PDF. Ciérralo y vuelve a intentar.
              </p>
            ) : result ? (
              <iframe src={result.url} title={title} className="size-full" />
            ) : (
              <span className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" aria-hidden />
                Generando…
              </span>
            )}
          </div>
          {result && !canShare && (
            <p className="mt-3 flex gap-2 text-xs text-muted-foreground">
              <Info className="mt-0.5 size-3.5 shrink-0 text-primary-text" aria-hidden />
              <span>
                Desde aquí no se puede adjuntar el PDF directo a WhatsApp (pasa en computadora):
                descárgalo y arrástralo al chat
                {linkHint ? ", o manda el mensaje con el enlace, que ya trae el PDF" : ""}.
              </span>
            </p>
          )}
        </DialogBody>
        <DialogFooter>
          {result && (
            <Button asChild variant="ghost">
              <a href={result.url} target="_blank" rel="noopener noreferrer">
                <ExternalLink />
                Abrir
              </a>
            </Button>
          )}
          {canShare && (
            <Button type="button" variant="outline" onClick={() => void share()}>
              <Share2 />
              Compartir
            </Button>
          )}
          {result ? (
            <Button asChild>
              <a href={result.url} download={fileName}>
                <Download />
                Descargar PDF
              </a>
            </Button>
          ) : (
            <Button type="button" disabled>
              <Download />
              Descargar PDF
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
