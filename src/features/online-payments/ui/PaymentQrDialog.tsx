"use client";

import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { formatCents } from "@/shared/lib/format";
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

const expiry = new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeStyle: "short" });

/**
 * "Mostrar QR" (Fase 21, D-21.8): el enlace de pago vigente pintado como QR para que el cliente lo
 * escanee con su cámara y pague en Mercado Pago desde su teléfono. Es el mismo enlace: el pago se
 * registra solo. Negro sobre blanco siempre, aunque la app esté en modo oscuro, para que lo lea
 * cualquier cámara. La librería se carga sólo al abrirlo.
 */
/** El QR del enlace con su monto y vencimiento (en el diálogo o dentro de "Cobrar en línea"). */
export function PaymentQr({
  url,
  amountCents,
  expiresAt,
}: {
  url: string;
  amountCents: number;
  expiresAt: number;
}) {
  const [image, setImage] = useState<{ url: string; src: string } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    if (image?.url === url) return;
    let alive = true;
    import("qrcode")
      .then((QRCode) =>
        QRCode.toDataURL(url, {
          errorCorrectionLevel: "M",
          margin: 2,
          width: 640,
          color: { dark: "#000000", light: "#ffffff" },
        }),
      )
      .then((src) => {
        if (alive) setImage({ url, src });
      })
      .catch(() => {
        if (alive) setFailed(url);
      });
    return () => {
      alive = false;
    };
  }, [url, image?.url]);

  const ready = image?.url === url ? image.src : null;

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="grid aspect-square w-full max-w-72 place-items-center rounded-xl border border-border bg-card p-2">
        {ready ? (
          // eslint-disable-next-line @next/next/no-img-element -- imagen generada en el navegador
          <img
            src={ready}
            alt={`Código QR para pagar ${formatCents(amountCents)}`}
            className="size-full rounded-lg"
          />
        ) : failed === url ? (
          <p className="px-4 text-center text-sm text-muted-foreground">
            No se pudo dibujar el QR. Manda el enlace por WhatsApp.
          </p>
        ) : (
          <Loader2 className="size-6 animate-spin text-muted-foreground" aria-hidden />
        )}
      </div>
      <span className="font-mono text-3xl font-semibold text-foreground">
        {formatCents(amountCents)}
      </span>
      <span className="text-xs text-muted-foreground">Vence el {expiry.format(expiresAt)}</span>
    </div>
  );
}

export function PaymentQrDialog({
  open,
  onClose,
  url,
  amountCents,
  expiresAt,
  folio,
}: {
  open: boolean;
  onClose: () => void;
  url: string;
  amountCents: number;
  expiresAt: number;
  folio: string;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Pagar con QR</DialogTitle>
          <DialogDescription>
            Que el cliente lo escanee con la cámara de su teléfono y pague con tarjeta o su cuenta
            de Mercado Pago. El pago se registra solo en {folio}.
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          {open && <PaymentQr url={url} amountCents={amountCents} expiresAt={expiresAt} />}
        </DialogBody>
        <DialogFooter>
          <Button onClick={onClose}>Listo</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
