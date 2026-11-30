"use client";

import { Download, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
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
} from "@/shared/ui/responsive-dialog";

type PreviewRequest = { workspaceId: string; validDays: number; terms: string };

/**
 * Vista previa de Documentos PDF: una cotización de ejemplo con lo que está guardado (logo, color,
 * contacto, pie, marca de agua y las condiciones "siempre"). react-pdf se carga al pedirla.
 */
export function PdfPreviewDialog({
  request,
  onClose,
}: {
  request: PreviewRequest | null;
  onClose: () => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!request) return;
    let cancelled = false;
    let created: string | null = null;
    void (async () => {
      try {
        const { quotationPdfBlob, sampleQuotation } =
          await import("@/features/quotations/lib/quotation-pdf");
        const blob = await quotationPdfBlob(
          sampleQuotation({
            terms: request.terms,
            validDays: request.validDays,
            locationName: "Bodega principal",
          }),
          request.workspaceId,
        );
        if (cancelled) return;
        created = URL.createObjectURL(blob);
        setUrl(created);
      } catch (error) {
        logger.actionError("PdfPreviewDialog.generate", error);
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      if (created) URL.revokeObjectURL(created);
      setUrl(null);
      setFailed(false);
    };
  }, [request]);

  return (
    <Dialog open={request !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Así sale tu cotización</DialogTitle>
          <DialogDescription>
            Es un ejemplo con datos inventados; la nota de venta y la remisión usan el mismo
            encabezado, pie y marca de agua.
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          {failed ? (
            <p className="py-10 text-center text-sm text-destructive">
              No se pudo generar el ejemplo. Inténtalo de nuevo.
            </p>
          ) : url ? (
            <iframe
              src={url}
              title="Ejemplo de cotización en PDF"
              className="h-[70svh] w-full rounded-lg border border-border bg-muted"
            />
          ) : (
            <div className="flex h-[40svh] items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" aria-hidden />
              Generando el ejemplo…
            </div>
          )}
        </DialogBody>
        <DialogFooter>
          {url && (
            <Button asChild variant="outline">
              <a href={url} download="cotizacion-ejemplo.pdf">
                <Download />
                Descargar
              </a>
            </Button>
          )}
          <Button onClick={onClose}>Listo</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
