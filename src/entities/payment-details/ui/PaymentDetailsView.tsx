"use client";

import { Check, Copy, ExternalLink } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/shared/ui/button";
import {
  formatCardNumber,
  formatClabe,
  normalizeDigits,
  type PaymentDetails,
} from "../model/schema";

function CopyRow({ label, value, copyValue }: { label: string; value: string; copyValue: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(copyValue);
      setCopied(true);
      toast.success(`${label} copiada`);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error("No se pudo copiar; mantén presionado el número.");
    }
  }
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background/50 px-3 py-2">
      <div className="flex min-w-0 flex-col">
        <span className="text-xs text-muted-foreground">{label}</span>
        <span className="font-mono text-sm break-all text-foreground select-all">{value}</span>
      </div>
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="shrink-0"
        aria-label={`Copiar ${label.toLowerCase()}`}
        onClick={() => void copy()}
      >
        {copied ? <Check className="text-primary-text" /> : <Copy />}
      </Button>
    </div>
  );
}

/**
 * Los datos de pago como los ve quien paga (Fase 17): beneficiario, banco, CLABE y tarjeta con
 * botón de copiar, el link si hay y las instrucciones. Lo usan el seguimiento público y la
 * pestaña Cobro para quien los dicta por teléfono.
 */
export function PaymentDetailsView({
  details,
}: {
  details: Pick<
    PaymentDetails,
    "holder" | "bank" | "clabe" | "cardNumber" | "payLinkUrl" | "instructions"
  >;
}) {
  return (
    <div className="flex flex-col gap-2">
      {(details.holder || details.bank) && (
        <dl className="grid grid-cols-2 gap-2 text-sm">
          {details.holder && (
            <div className="flex flex-col">
              <dt className="text-xs text-muted-foreground">Beneficiario</dt>
              <dd className="text-foreground">{details.holder}</dd>
            </div>
          )}
          {details.bank && (
            <div className="flex flex-col">
              <dt className="text-xs text-muted-foreground">Banco</dt>
              <dd className="text-foreground">{details.bank}</dd>
            </div>
          )}
        </dl>
      )}
      {details.clabe && (
        <CopyRow
          label="CLABE"
          value={formatClabe(details.clabe)}
          copyValue={normalizeDigits(details.clabe)}
        />
      )}
      {details.cardNumber && (
        <CopyRow
          label="Tarjeta"
          value={formatCardNumber(details.cardNumber)}
          copyValue={normalizeDigits(details.cardNumber)}
        />
      )}
      {details.payLinkUrl && (
        <Button asChild variant="outline" className="w-full">
          <a href={details.payLinkUrl} target="_blank" rel="noopener noreferrer nofollow">
            <ExternalLink />
            Pagar con el link de la tienda
          </a>
        </Button>
      )}
      {details.instructions && (
        <p className="text-sm whitespace-pre-line text-muted-foreground">{details.instructions}</p>
      )}
    </div>
  );
}
