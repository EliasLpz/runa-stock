import { CheckCircle2, MessageCircle } from "lucide-react";
import {
  TICKET_PUBLIC_LABELS,
  ticketCode,
  type TicketLine,
  type TicketStatus,
} from "@/entities/ticket/model/schema";
import { whatsAppNumber } from "@/entities/sale/model/schema";
import { formatCents } from "@/shared/lib/format";
import { Button } from "@/shared/ui/button";

const STEPS: TicketStatus[] = ["new", "in_progress", "ready", "delivered"];

/** Seguimiento público de un ticket: en qué va y qué se pidió (sin notas internas). */
export function TicketTracking({
  ticketId,
  status,
  storeTitle,
  whatsapp,
  lines,
  totalCents,
}: {
  ticketId: string;
  status: TicketStatus;
  storeTitle: string;
  whatsapp: string | null;
  lines: TicketLine[];
  totalCents: number;
}) {
  const number = whatsAppNumber(whatsapp);
  const reached = STEPS.indexOf(status);
  const code = ticketCode(ticketId);
  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-6 px-4 py-10">
      <div className="flex flex-col gap-1">
        <p className="text-sm text-muted-foreground">{storeTitle}</p>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Pedido <span className="font-mono">{code}</span>
        </h1>
        <p className="text-foreground">{TICKET_PUBLIC_LABELS[status]}</p>
      </div>
      {status !== "cancelled" && (
        <ol className="flex flex-col gap-2">
          {STEPS.map((step, index) => (
            <li
              key={step}
              className={`flex items-center gap-2 text-sm ${index <= reached ? "text-foreground" : "text-muted-foreground"}`}
            >
              <CheckCircle2
                className={`size-4 ${index <= reached ? "text-primary-text" : "text-muted-foreground"}`}
                aria-hidden
              />
              {TICKET_PUBLIC_LABELS[step]}
            </li>
          ))}
        </ol>
      )}
      <ul className="flex flex-col gap-2">
        {lines.map((line) => (
          <li
            key={line.productId}
            className="flex justify-between gap-2 rounded-lg border border-border bg-card p-3 text-sm"
          >
            <span className="text-foreground">
              <span className="font-mono">{line.qty}</span> × {line.name}
            </span>
            <span className="font-mono text-muted-foreground">
              {line.priceCents !== null ? formatCents(line.qty * line.priceCents) : "—"}
            </span>
          </li>
        ))}
      </ul>
      <p className="text-right text-sm text-muted-foreground">
        Total estimado{" "}
        <span className="font-mono text-lg text-foreground">{formatCents(totalCents)}</span>
      </p>
      <p className="text-xs text-muted-foreground">
        Guarda esta página para ver cómo va tu pedido. El precio final se confirma al entregar.
      </p>
      {number && (
        <Button asChild>
          <a
            href={`https://wa.me/${number}?text=${encodeURIComponent(`Hola, sobre mi pedido ${code}`)}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            <MessageCircle />
            Escribir por WhatsApp
          </a>
        </Button>
      )}
    </div>
  );
}
