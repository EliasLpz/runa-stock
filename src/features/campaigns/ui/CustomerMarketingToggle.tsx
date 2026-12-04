"use client";

import { Loader2, Mail, MailX } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  MARKETING_OPT_OUT_LABELS,
  marketingStatus,
  teamCanOptIn,
  type Customer,
} from "@/entities/customer";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/shared/ui/alert-dialog";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { setCustomerMarketing } from "../api/campaigns";

/**
 * Promociones por correo de un cliente en la tabla de Clientes (Fase 25, D-25.3). Prenderlas pide
 * confirmar que el cliente lo pidió; quien se dio de baja él mismo sólo vuelve desde la tienda.
 */
export function CustomerMarketingToggle({
  workspaceId,
  customer,
  canWrite,
}: {
  workspaceId: string;
  customer: Customer;
  canWrite: boolean;
}) {
  const { isOffline } = useNetworkStatus();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const status = marketingStatus(customer.marketing);
  const check = teamCanOptIn(customer.marketing, customer.email);

  async function change(optIn: boolean) {
    setBusy(true);
    try {
      await setCustomerMarketing({ workspaceId, linkId: customer.linkId, optIn });
      toast.success(optIn ? "Le llegarán tus promociones" : "Ya no le llegarán promociones");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo guardar");
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  }

  const label =
    status === "subscribed" ? (
      <Badge variant="outline" className="gap-1">
        <Mail className="size-3" aria-hidden />
        Acepta
      </Badge>
    ) : status === "unsubscribed" && customer.marketing?.optOutReason ? (
      <span className="text-xs text-muted-foreground">
        {MARKETING_OPT_OUT_LABELS[customer.marketing.optOutReason]}
      </span>
    ) : (
      <span className="text-muted-foreground">—</span>
    );

  if (!canWrite || customer.archivedAt) return label;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {label}
      {status === "subscribed" ? (
        <Button
          size="sm"
          variant="ghost"
          disabled={busy || isOffline}
          onClick={() => void change(false)}
        >
          {busy ? <Loader2 className="animate-spin" /> : <MailX />}
          Quitar
        </Button>
      ) : (
        check.ok && (
          <Button
            size="sm"
            variant="ghost"
            disabled={busy || isOffline}
            onClick={() => setConfirming(true)}
          >
            {busy ? <Loader2 className="animate-spin" /> : <Mail />}
            Aceptó
          </Button>
        )
      )}
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿{customer.name} te pidió recibir promociones?</AlertDialogTitle>
            <AlertDialogDescription>
              Sólo márcalo si el cliente lo aceptó. Le llegarán a {customer.email} y en cada correo
              se puede dar de baja con un clic.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => void change(true)}>Sí, lo aceptó</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
