"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { moveTicket, ticketCode, type Ticket, type TicketStatus } from "@/entities/ticket";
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

/**
 * Confirmación para cerrar un ticket (entregado o cancelado ya no se mueve). Al entregar se ofrece
 * registrar la venta con sus líneas (D-12.3): el ticket la sugiere, no la genera.
 */
export function ConfirmTicketMoveDialog({
  workspaceId,
  ticket,
  to,
  byName,
  onClose,
  onDelivered,
}: {
  workspaceId: string;
  ticket: Ticket;
  to: Extract<TicketStatus, "delivered" | "cancelled">;
  byName: string | null;
  onClose: () => void;
  /** Al entregar: `true` si quiere registrar la venta ahora. */
  onDelivered: (registerSale: boolean) => void;
}) {
  const { isOffline } = useNetworkStatus();
  const [busy, setBusy] = useState(false);
  const delivered = to === "delivered";

  async function submit(registerSale: boolean) {
    setBusy(true);
    try {
      await moveTicket(workspaceId, ticket.id, to, byName);
      toast.success(`${ticketCode(ticket.id)} ${delivered ? "entregado" : "cancelado"}`);
      if (delivered) onDelivered(registerSale);
      else onClose();
    } catch {
      toast.error("No se pudo mover el ticket");
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            ¿{delivered ? "Entregar" : "Cancelar"} {ticketCode(ticket.id)}?
          </DialogTitle>
          <DialogDescription>
            {delivered
              ? "Queda cerrado. Si lo cobraste, registra la venta con sus productos ya cargados."
              : "Queda cerrado y ya no se puede mover."}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="flex-wrap gap-2">
          <Button variant="outline" onClick={onClose}>
            No
          </Button>
          {delivered ? (
            <>
              <Button
                variant="outline"
                onClick={() => void submit(false)}
                disabled={busy || isOffline}
              >
                Sólo entregar
              </Button>
              <Button onClick={() => void submit(true)} disabled={busy || isOffline}>
                {busy && <Loader2 className="animate-spin" />}
                Entregar y registrar venta
              </Button>
            </>
          ) : (
            <Button
              variant="destructive"
              onClick={() => void submit(false)}
              disabled={busy || isOffline}
            >
              {busy && <Loader2 className="animate-spin" />}
              Sí, cancelar
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
