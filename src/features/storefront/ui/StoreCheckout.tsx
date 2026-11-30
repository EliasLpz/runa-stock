"use client";

import { Loader2, Send } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { requestPushNotice } from "@/entities/push";
import { createTicket, ticketInputSchema } from "@/entities/ticket";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
import { formatCents } from "@/shared/lib/format";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";
import { cartTotal, toTicketLines, type StoreCartLine } from "../model/cart";

/**
 * Mandar el pedido (D-12.2): nombre, teléfono, correo opcional y nota. No se paga aquí; la ubicación
 * confirma por WhatsApp o en mostrador. Devuelve el id del ticket para su seguimiento. Con correo, el
 * aviso del pedido (`requestPushNotice`) también le manda al cliente el registro (fase 2).
 */
export function StoreCheckout({
  workspaceId,
  locationId,
  lines,
  onPlaced,
}: {
  workspaceId: string;
  locationId: string;
  lines: StoreCartLine[];
  onPlaced: (ticketId: string) => void;
}) {
  const { isOffline } = useNetworkStatus();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const parsed = ticketInputSchema.safeParse({
    customerName: name,
    customerPhone: phone,
    customerEmail: email,
    note,
  });
  const emailError =
    !parsed.success && email.trim()
      ? parsed.error.issues.find((issue) => issue.path[0] === "customerEmail")?.message
      : undefined;

  async function submit() {
    if (!parsed.success || lines.length === 0) return;
    setBusy(true);
    try {
      const id = await createTicket(workspaceId, locationId, parsed.data, toTicketLines(lines));
      requestPushNotice(workspaceId, "ticket", id);
      onPlaced(id);
    } catch {
      toast.error("No se pudo mandar tu pedido. Revisa tu conexión e inténtalo otra vez.");
      setBusy(false);
    }
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="store-name">Tu nombre</Label>
        <Input
          id="store-name"
          autoComplete="name"
          value={name}
          maxLength={80}
          onChange={(event) => setName(event.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="store-phone">Teléfono (WhatsApp)</Label>
        <Input
          id="store-phone"
          type="tel"
          autoComplete="tel"
          inputMode="tel"
          value={phone}
          maxLength={20}
          onChange={(event) => setPhone(event.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="store-email">Correo (opcional)</Label>
        <Input
          id="store-email"
          type="email"
          autoComplete="email"
          inputMode="email"
          value={email}
          maxLength={120}
          aria-invalid={Boolean(emailError)}
          onChange={(event) => setEmail(event.target.value)}
        />
        <p className={emailError ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
          {emailError ?? "Si lo pones, te mandamos el registro de tu pedido."}
        </p>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="store-note">Nota (opcional)</Label>
        <Textarea
          id="store-note"
          value={note}
          maxLength={500}
          placeholder="Color, cuándo pasas, si quieres envío…"
          onChange={(event) => setNote(event.target.value)}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        No se cobra aquí: te confirmamos disponibilidad y precio final por WhatsApp.
      </p>
      <Button type="submit" disabled={busy || isOffline || !parsed.success || lines.length === 0}>
        {busy ? <Loader2 className="animate-spin" /> : <Send />}
        Mandar pedido · <span className="font-mono">{formatCents(cartTotal(lines))}</span>
      </Button>
    </form>
  );
}
