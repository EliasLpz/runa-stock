"use client";

import {
  Copy,
  CreditCard,
  ExternalLink,
  Link2,
  Loader2,
  MessageCircle,
  QrCode,
  RefreshCw,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { MIN_ONLINE_CENTS } from "@/entities/payment";
import { usePaymentStatus } from "@/entities/payment-details";
import { renderMessage } from "@/entities/messaging";
import type { OnlineCheckout } from "@/entities/sale";
import { logShare } from "@/entities/shared-doc";
import { useMessageTemplate, WhatsAppShareButton } from "@/features/whatsapp-share";
import { useWorkspaceFeatureFlags } from "@/entities/workspace";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
import { useNow } from "@/shared/hooks/useNow";
import { formatCents } from "@/shared/lib/format";
import { whatsAppHref } from "@/shared/lib/whatsapp";
import { centsToInput, parsePesosInput } from "@/shared/lib/money";
import { Button } from "@/shared/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/responsive-dialog";
import { createOnlineCheckout } from "../api/online-payments";
import { PaymentQr, PaymentQrDialog } from "./PaymentQrDialog";

const expiry = new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeStyle: "short" });

type ChargeTarget = { kind: "sale" | "quotation"; id: string };

/**
 * ¿Esta ubicación cobra en línea? Bandera de la bodega (global o piloto, D-18.1) y una cuenta
 * conectada ahí (el "sí/no" de `paymentStatus`, D-18.7). Quien opera lo sabe sin leer la cuenta.
 */
export function useOnlineChargeAvailable(workspaceId: string | null, locationId: string | null) {
  const { flags } = useWorkspaceFeatureFlags(workspaceId);
  const { status } = usePaymentStatus(
    flags.enableOnlinePayments ? workspaceId : null,
    flags.enableOnlinePayments ? locationId : null,
  );
  return flags.enableOnlinePayments && status?.onlineEnabled === true;
}

/** Mensaje del enlace de pago con el texto de la ubicación (Fase 20, D-20.4). */
function shareText(
  template: string,
  input: {
    business: string;
    folio: string;
    amountCents: number;
    url: string;
    customerName: string | null;
  },
) {
  return renderMessage(template, {
    nombre: input.customerName ?? "",
    folio: input.folio,
    monto: formatCents(input.amountCents),
    enlace: input.url,
    bodega: input.business,
  });
}

async function copy(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(done);
  } catch {
    toast.error("No se pudo copiar");
  }
}

/**
 * "Cobrar en línea" (Fase 18, D-P8) en la venta, la cotización y el ticket: genera el enlace de
 * pago por el saldo (o un anticipo, D-P13) con la cuenta de ESTA ubicación y lo comparte por
 * WhatsApp o copiado. Con un enlace vigente se vuelve "Enlace de pago" para mandarlo otra vez.
 * El pago se asienta solo cuando el proveedor lo confirma; aquí no se registra nada a mano.
 */
export function OnlineChargeButton({
  workspaceId,
  target,
  folio,
  business,
  balanceCents,
  checkout,
  customerPhone,
  customerName = null,
  locationId,
  size = "default",
}: {
  workspaceId: string;
  target: ChargeTarget;
  folio: string;
  business: string;
  balanceCents: number;
  checkout: OnlineCheckout | null;
  customerPhone: string | null;
  customerName?: string | null;
  /** Ubicación que cobra: de ahí sale el texto del mensaje. */
  locationId: string;
  size?: "sm" | "default";
}) {
  const now = useNow();
  const { isOffline } = useNetworkStatus();
  const [open, setOpen] = useState(false);
  const [dialogKey, setDialogKey] = useState(0);
  const [qrOpen, setQrOpen] = useState(false);
  const template = useMessageTemplate(workspaceId, locationId, "paymentLink");
  if (balanceCents < MIN_ONLINE_CENTS) return null;

  const live = checkout && checkout.expiresAt > now ? checkout : null;
  const log = {
    workspaceId,
    kind: target.kind,
    docId: target.id,
    messageKind: "paymentLink",
  } as const;
  const openDialog = () => {
    setDialogKey((key) => key + 1);
    setOpen(true);
  };

  return (
    <>
      {live ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size={size} variant="outline">
              <Link2 />
              Enlace de pago
              <span className="font-mono">{formatCents(live.amountCents)}</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="max-w-72">
            <p className="px-2 py-1.5 text-xs text-muted-foreground">
              Vence el {expiry.format(live.expiresAt)}. Se registra solo al pagarse.
            </p>
            <DropdownMenuSeparator />
            {/* Sin teléfono, WhatsApp pide elegir el contacto (Fase 20). */}
            <DropdownMenuItem asChild>
              <a
                href={whatsAppHref(
                  customerPhone,
                  shareText(template, {
                    business,
                    folio,
                    amountCents: live.amountCents,
                    url: live.url,
                    customerName,
                  }),
                )}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => void logShare(log)}
              >
                <MessageCircle />
                Mandar por WhatsApp
              </a>
            </DropdownMenuItem>
            {/* Fase 21 (D-21.8): el cliente enfrente lo escanea y paga desde su teléfono. */}
            <DropdownMenuItem onSelect={() => setQrOpen(true)}>
              <QrCode />
              Mostrar QR
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => void copy(live.url, "Enlace copiado")}>
              <Copy />
              Copiar enlace
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <a href={live.url} target="_blank" rel="noopener noreferrer">
                <ExternalLink />
                Abrir enlace
              </a>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem disabled={isOffline} onSelect={openDialog}>
              <RefreshCw />
              Otro monto
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <Button size={size} variant="outline" disabled={isOffline} onClick={openDialog}>
          <CreditCard />
          Cobrar en línea
        </Button>
      )}
      {live && (
        <PaymentQrDialog
          open={qrOpen}
          onClose={() => setQrOpen(false)}
          url={live.url}
          amountCents={live.amountCents}
          expiresAt={live.expiresAt}
          folio={folio}
        />
      )}
      <ChargeDialog
        key={dialogKey}
        open={open}
        onClose={() => setOpen(false)}
        workspaceId={workspaceId}
        target={target}
        folio={folio}
        business={business}
        balanceCents={balanceCents}
        phone={customerPhone}
        customerName={customerName}
        template={template}
      />
    </>
  );
}

function ChargeDialog({
  open,
  onClose,
  workspaceId,
  target,
  folio,
  business,
  balanceCents,
  phone,
  customerName,
  template,
}: {
  open: boolean;
  onClose: () => void;
  workspaceId: string;
  target: ChargeTarget;
  folio: string;
  business: string;
  balanceCents: number;
  phone: string | null;
  customerName: string | null;
  template: string;
}) {
  const [raw, setRaw] = useState(centsToInput(balanceCents));
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{
    url: string;
    amountCents: number;
    expiresAt: number;
  } | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const parsed = parsePesosInput(raw);
  const error =
    parsed === null || Number.isNaN(parsed)
      ? "Escribe un monto"
      : parsed > balanceCents
        ? `No puede ser más de lo que falta (${formatCents(balanceCents)})`
        : parsed < MIN_ONLINE_CENTS
          ? `El mínimo en línea es ${formatCents(MIN_ONLINE_CENTS)}`
          : null;

  async function generate() {
    if (error || parsed === null) return;
    setBusy(true);
    try {
      const created = await createOnlineCheckout({
        workspaceId,
        target,
        amountCents: parsed === balanceCents ? null : parsed,
      });
      setResult({
        url: created.url,
        amountCents: created.amountCents,
        expiresAt: created.expiresAt,
      });
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "No se pudo generar el enlace");
    } finally {
      setBusy(false);
    }
  }

  const message = result
    ? shareText(template, {
        business,
        folio,
        customerName,
        url: result.url,
        amountCents: result.amountCents,
      })
    : "";

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cobrar en línea</DialogTitle>
          <DialogDescription>
            El cliente paga con tarjeta o saldo de Mercado Pago y el dinero llega directo a la
            cuenta de esta ubicación. El pago se registra solo al confirmarse. El enlace dura 48
            horas.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4">
          {result && qrOpen ? (
            <PaymentQr
              url={result.url}
              amountCents={result.amountCents}
              expiresAt={result.expiresAt}
            />
          ) : result ? (
            <div className="flex flex-col gap-2 rounded-lg border border-border bg-muted/40 p-3">
              <span className="text-sm text-muted-foreground">
                Enlace por{" "}
                <span className="font-mono text-foreground">{formatCents(result.amountCents)}</span>
              </span>
              <span className="truncate font-mono text-xs text-foreground">{result.url}</span>
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="online-charge-amount">Monto</Label>
              <Input
                id="online-charge-amount"
                inputMode="decimal"
                className="font-mono"
                value={raw}
                onChange={(event) => setRaw(event.target.value)}
                aria-invalid={error !== null}
              />
              <p className={error ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
                {error ?? `Falta ${formatCents(balanceCents)}. Puedes pedir menos como anticipo.`}
              </p>
            </div>
          )}
        </DialogBody>
        <DialogFooter>
          {result ? (
            <>
              <WhatsAppShareButton
                phone={phone}
                text={message}
                label="Mandar por WhatsApp"
                variant="default"
                log={{
                  workspaceId,
                  kind: target.kind,
                  docId: target.id,
                  messageKind: "paymentLink",
                }}
              />
              <Button variant="outline" onClick={() => setQrOpen((value) => !value)}>
                <QrCode />
                {qrOpen ? "Ocultar QR" : "Mostrar QR"}
              </Button>
              <Button variant="outline" onClick={() => void copy(result.url, "Enlace copiado")}>
                <Copy />
                Copiar enlace
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" onClick={onClose} disabled={busy}>
                Cancelar
              </Button>
              <Button onClick={() => void generate()} disabled={busy || error !== null}>
                {busy ? <Loader2 className="animate-spin" /> : <Link2 />}
                Generar enlace
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
