"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { requestPushNotice } from "@/entities/push";
import { QUOTATION_STATUS_LABELS, useQuotation } from "@/entities/quotation";
import {
  cancelTicketWithQuotation,
  moveTicket,
  ticketCancelPath,
  ticketCode,
  ticketDeliverPath,
  type Ticket,
  type TicketStatus,
} from "@/entities/ticket";
import { ApproveQuotationDialog } from "@/features/quotations";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";

type Props = {
  workspaceId: string;
  slug: string;
  ticket: Ticket;
  to: Extract<TicketStatus, "delivered" | "cancelled">;
  byName: string | null;
  /** Si quien mueve puede vender o aprobar en la ubicación del ticket. */
  canSell: boolean;
  onClose: () => void;
  /** Ir a vender el ticket y entregarlo con esa venta. */
  onSell: () => void;
};

/**
 * Cerrar un ticket (entregado o cancelado ya no se mueve). El ticket sólo lleva el estado y quien
 * descuenta es su venta, así que **nunca se entrega sin venta**: si ya la tiene, se cierra; si va
 * con cotización, se aprueba y se entrega en un paso; si no tiene nada, se vende ahí mismo.
 * Cancelar no pide venta, pero el que ya la tiene no se cancela (primero se cancela la venta).
 */
export function ConfirmTicketMoveDialog(props: Props) {
  if (props.to === "delivered" && ticketDeliverPath(props.ticket) === "approve") {
    return <DeliverWithQuotation {...props} />;
  }
  return <CloseTicketDialog {...props} />;
}

function CloseTicketDialog({
  workspaceId,
  slug,
  ticket,
  to,
  byName,
  canSell,
  onClose,
  onSell,
}: Props) {
  const { isOffline } = useNetworkStatus();
  const [busy, setBusy] = useState(false);
  const code = ticketCode(ticket.id);
  const delivered = to === "delivered";
  const deliverPath = ticketDeliverPath(ticket);
  const cancelPath = ticketCancelPath(ticket);

  async function submit() {
    setBusy(true);
    try {
      if (!delivered && cancelPath === "server") {
        const result = await cancelTicketWithQuotation(workspaceId, ticket.id);
        toast.success(
          result.quotationRejected
            ? `${code} cancelado y su cotización rechazada`
            : `${code} cancelado`,
        );
      } else {
        await moveTicket(workspaceId, ticket.id, to, byName);
        // Fase 2: cancelado le avisa al cliente por correo, si dejó uno (lo decide el servidor).
        if (!delivered) requestPushNotice(workspaceId, "ticket-status", ticket.id);
        toast.success(`${code} ${delivered ? "entregado" : "cancelado"}`);
      }
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo mover el ticket");
      setBusy(false);
    }
  }

  const saleLink = ticket.saleId ? (
    <Button asChild variant="outline">
      <Link href={`/${slug}/ventas/${ticket.saleId}`}>Ver venta</Link>
    </Button>
  ) : null;

  let description: string;
  let action: ReactNode = null;
  if (delivered && deliverPath === "sell") {
    description = canSell
      ? "Para entregarlo hay que registrar su venta: con ella se descuenta el inventario y el ticket queda entregado."
      : "Para entregarlo hay que registrar su venta, y eso lo hace quien vende en la ubicación del ticket.";
    action = canSell ? <Button onClick={onSell}>Vender y entregar</Button> : null;
  } else if (delivered) {
    description = "Queda cerrado con su venta, que ya descontó el inventario.";
    action = (
      <Button onClick={() => void submit()} disabled={busy || isOffline}>
        {busy && <Loader2 className="animate-spin" />}
        Sí, entregar
      </Button>
    );
  } else if (cancelPath === "blocked") {
    description =
      "Ya tiene su venta. Para cancelarlo, cancela primero la venta (regresa el inventario) y luego el ticket.";
    action = saleLink;
  } else {
    description =
      cancelPath === "server"
        ? "Queda cerrado y su cotización se marca como rechazada, para que nadie la apruebe después."
        : "Queda cerrado y ya no se puede mover.";
    action = (
      <Button variant="destructive" onClick={() => void submit()} disabled={busy || isOffline}>
        {busy && <Loader2 className="animate-spin" />}
        Sí, cancelar
      </Button>
    );
  }

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            ¿{delivered ? "Entregar" : "Cancelar"} {code}?
          </DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter className="flex-wrap gap-2">
          <Button variant="outline" onClick={onClose}>
            {action ? "No" : "Cerrar"}
          </Button>
          {action}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Entregar un ticket que va con cotización: se aprueba (ahí se vuelve venta y descuenta) y el
 * ticket queda entregado. Si la cotización no está emitida, o no se puede aprobar aquí, se explica
 * qué falta resolver.
 */
function DeliverWithQuotation({ workspaceId, slug, ticket, canSell, onClose }: Props) {
  const quotationId = ticket.quotationId ?? "";
  const { quotation, isLoading } = useQuotation(workspaceId, quotationId);
  const code = ticketCode(ticket.id);

  if (quotation && quotation.status === "sent" && canSell) {
    return (
      <ApproveQuotationDialog
        workspaceId={workspaceId}
        quotation={quotation}
        open
        onClose={onClose}
        onApproved={onClose}
        deliverTicket={code}
      />
    );
  }

  const folio = quotation?.folio ?? "La cotización";
  const description = isLoading
    ? null
    : !quotation
      ? "No encontramos su cotización."
      : quotation.status === "draft"
        ? `${folio} sigue en borrador: emítela y apruébala para entregar el ticket.`
        : quotation.status === "rejected"
          ? `${folio} se rechazó. Descongélala para ajustarla, o cancela el ticket.`
          : quotation.status === "approved"
            ? `${folio} ya se aprobó en la venta ${quotation.saleFolio ?? ""}, pero el ticket no quedó ligado a ella.`
            : `Para entregarlo hay que aprobar ${folio}, y eso lo hace quien vende en la ubicación del ticket.`;

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>¿Entregar {code}?</DialogTitle>
          <DialogDescription>
            {description ?? <Loader2 className="size-4 animate-spin" aria-hidden />}
          </DialogDescription>
        </DialogHeader>
        {quotation && (
          <p className="text-sm text-muted-foreground">
            Estado de la cotización:{" "}
            <span className="text-foreground">{QUOTATION_STATUS_LABELS[quotation.status]}</span>
          </p>
        )}
        <DialogFooter className="flex-wrap gap-2">
          <Button variant="outline" onClick={onClose}>
            Cerrar
          </Button>
          {quotation && (
            <Button asChild>
              <Link href={`/${slug}/cotizaciones/${quotation.id}`}>Ver cotización</Link>
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
