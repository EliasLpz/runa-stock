"use client";

import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  Clock,
  FileText,
  Info,
  Mail,
  MessageCircle,
  Receipt,
  Store,
  Ticket as TicketIcon,
  TriangleAlert,
  Truck,
  UserPlus,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useActiveLocation } from "@/entities/location";
import {
  canReadPaymentDetails,
  chargeBalanceCents,
  hasPaymentMethod,
  usePaymentDetails,
  type LinkedCharge,
  type PaymentDetails,
} from "@/entities/payment-details";
import { requestPushNotice } from "@/entities/push";
import { useQuotation } from "@/entities/quotation";
import { useSale, whatsAppNumber, type OnlineCheckout } from "@/entities/sale";
import {
  useCurrentUserId,
  useCurrentWorkspaceId,
  useCurrentWorkspaceSlug,
  useSessionStore,
} from "@/entities/session";
import { formatAddress, useStorefront } from "@/entities/storefront";
import { useSaleAccess } from "@/entities/team";
import {
  canMoveTicket,
  isAwaitingOrderPayment,
  moveTicket,
  TICKET_STATUS_LABELS,
  TICKET_STATUSES,
  ticketCode,
  ticketLineKey,
  ticketLineName,
  useTickets,
  type Ticket,
  type TicketStatus,
} from "@/entities/ticket";
import { useWorkspaceFeatureFlags } from "@/entities/workspace";
import { CustomerFormDialog } from "@/features/customers";
import { OnlineChargeButton, useOnlineChargeAvailable } from "@/features/online-payments";
import { useMessageTemplate } from "@/features/whatsapp-share";
import { renderMessage } from "@/entities/messaging";
import { logShare } from "@/entities/shared-doc";
import { whatsAppHref } from "@/shared/lib/whatsapp";
import { SharePaymentDetailsButton } from "@/features/payment-details";
import { ConfirmTicketMoveDialog, ShippingTrackingField } from "@/features/tickets";
import { useNow } from "@/shared/hooks/useNow";
import { useOrigin } from "@/shared/hooks/useOrigin";
import { formatCents } from "@/shared/lib/format";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { Skeleton } from "@/shared/ui/skeleton";

/** Cerrados recientes por columna (lo viejo se consulta en ventas). */
const CLOSED_LIMIT = 15;

function ago(ms: number, now: number) {
  const minutes = Math.max(0, Math.round((now - ms) / 60_000));
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `hace ${hours} h`;
  return new Date(ms).toLocaleDateString("es-MX", { day: "numeric", month: "short" });
}

function Column({
  status,
  count,
  children,
}: {
  status: TicketStatus;
  count: number;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <section
      ref={setNodeRef}
      className={`flex min-h-40 w-72 shrink-0 flex-col gap-2 rounded-xl border p-2 ${
        isOver ? "border-primary bg-muted" : "border-border bg-card"
      }`}
    >
      <h2 className="flex items-center justify-between px-1 text-sm font-medium text-foreground">
        {TICKET_STATUS_LABELS[status]}
        <span className="font-mono text-xs text-muted-foreground">{count}</span>
      </h2>
      {children}
    </section>
  );
}

type ChargeShare = { details: PaymentDetails; storeTitle: string; trackingUrl: string | null };

/** Cobro en línea desde el ticket (Fase 18): la ubicación cobra en línea y quien mira vende ahí. */
type OnlineCharge = {
  business: string;
  target: { kind: "sale" | "quotation"; id: string };
  folio: string;
  checkout: OnlineCheckout | null;
};

/** Chip "Por cobrar $X" / "Pagado" y, con saldo, "Compartir datos de pago" (Fase 17). */
function ChargeChip({
  workspaceId,
  ticket,
  charge,
  share,
  online,
}: {
  workspaceId: string;
  ticket: Ticket;
  charge: LinkedCharge | null;
  share: ChargeShare | null;
  online: OnlineCharge | null;
}) {
  const balance = chargeBalanceCents(charge);
  if (balance === null) return null;
  return (
    <>
      {balance === 0 ? (
        <Badge variant="secondary">Pagado</Badge>
      ) : (
        <Badge variant="outline" className="font-mono text-primary-text">
          Por cobrar {formatCents(balance)}
        </Badge>
      )}
      {share && balance > 0 && (
        <div className="w-full" onPointerDown={(event) => event.stopPropagation()}>
          <SharePaymentDetailsButton
            storeTitle={share.storeTitle}
            ticketId={ticket.id}
            ticketCode={ticketCode(ticket.id)}
            balanceCents={balance}
            details={share.details}
            trackingUrl={share.trackingUrl}
            customerPhone={ticket.customerPhone}
            customerName={ticket.customerName}
            locationId={ticket.locationId}
          />
        </div>
      )}
      {online && balance > 0 && (
        <div className="w-full" onPointerDown={(event) => event.stopPropagation()}>
          <OnlineChargeButton
            size="sm"
            workspaceId={workspaceId}
            target={online.target}
            folio={online.folio}
            business={online.business}
            balanceCents={balance}
            checkout={online.checkout}
            customerPhone={ticket.customerPhone}
            customerName={ticket.customerName}
            locationId={ticket.locationId}
          />
        </div>
      )}
    </>
  );
}

function SaleCharge({
  workspaceId,
  ticket,
  saleId,
  share,
  onlineBusiness,
}: {
  workspaceId: string;
  ticket: Ticket;
  saleId: string;
  share: ChargeShare | null;
  onlineBusiness: string | null;
}) {
  const { sale } = useSale(workspaceId, saleId);
  const charge: LinkedCharge | null = sale
    ? { kind: "sale", status: sale.status, totalCents: sale.totalCents, paidCents: sale.paidCents }
    : null;
  const online =
    sale && onlineBusiness && sale.status === "completed"
      ? {
          business: onlineBusiness,
          target: { kind: "sale" as const, id: sale.id },
          folio: sale.folio,
          checkout: sale.onlineCheckout,
        }
      : null;
  return (
    <ChargeChip
      workspaceId={workspaceId}
      ticket={ticket}
      charge={charge}
      share={share}
      online={online}
    />
  );
}

function QuotationCharge({
  workspaceId,
  ticket,
  quotationId,
  share,
  onlineBusiness,
}: {
  workspaceId: string;
  ticket: Ticket;
  quotationId: string;
  share: ChargeShare | null;
  onlineBusiness: string | null;
}) {
  const { quotation } = useQuotation(workspaceId, quotationId);
  // Aprobada, el enlace nuevo vive en su venta.
  const approvedSaleId =
    onlineBusiness && quotation?.status === "approved" ? quotation.saleId : null;
  const { sale } = useSale(approvedSaleId ? workspaceId : null, approvedSaleId ?? "");
  const charge: LinkedCharge | null = quotation
    ? {
        kind: "quotation",
        status: quotation.status,
        totalCents: quotation.totalCents,
        paidCents: quotation.paidCents,
      }
    : null;
  const online =
    quotation && onlineBusiness && (quotation.status === "sent" || quotation.status === "approved")
      ? {
          business: onlineBusiness,
          target: approvedSaleId
            ? { kind: "sale" as const, id: approvedSaleId }
            : { kind: "quotation" as const, id: quotation.id },
          folio: quotation.folio,
          checkout: (approvedSaleId ? sale?.onlineCheckout : null) ?? quotation.onlineCheckout,
        }
      : null;
  return (
    <ChargeChip
      workspaceId={workspaceId}
      ticket={ticket}
      charge={charge}
      share={share}
      online={online}
    />
  );
}

function TicketCharge({
  workspaceId,
  ticket,
  share,
  onlineBusiness,
}: {
  workspaceId: string;
  ticket: Ticket;
  share: ChargeShare | null;
  onlineBusiness: string | null;
}) {
  if (ticket.saleId) {
    return (
      <SaleCharge
        workspaceId={workspaceId}
        ticket={ticket}
        saleId={ticket.saleId}
        share={share}
        onlineBusiness={onlineBusiness}
      />
    );
  }
  if (ticket.quotationId) {
    return (
      <QuotationCharge
        workspaceId={workspaceId}
        ticket={ticket}
        quotationId={ticket.quotationId}
        share={share}
        onlineBusiness={onlineBusiness}
      />
    );
  }
  return null;
}

function Card({
  workspaceId,
  ticket,
  movable,
  slug,
  now,
  canLink,
  canSeeCharge,
  payment,
  onlineBusiness,
  message,
  byName,
  onMove,
}: {
  workspaceId: string;
  byName: string | null;
  /** Texto del aviso al cliente (Fase 20) y el nombre con que se firma. */
  message: { template: string; business: string };
  ticket: Ticket;
  movable: boolean;
  slug: string;
  now: number;
  canLink: boolean;
  /** Puede leer la venta o cotización ligada (quien vende ahí o el admin de la principal). */
  canSeeCharge: boolean;
  /** Datos de pago publicados de la ubicación activa, si se pueden compartir (Fase 17). */
  payment: { details: PaymentDetails; storeTitle: string } | null;
  /** Nombre con el que se comparte el enlace de pago, si la ubicación cobra en línea (Fase 18). */
  onlineBusiness: string | null;
  onMove: (to: TicketStatus) => void;
}) {
  const origin = useOrigin();
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: ticket.id,
    disabled: !movable,
  });
  const number = whatsAppNumber(ticket.customerPhone);
  const open = ticket.status !== "delivered" && ticket.status !== "cancelled";
  // El mensaje lleva el enlace de seguimiento (Ajustes 9): el cliente lo conserva en su chat.
  const tracking = origin ? `${origin}/${slug}/pedido/${ticket.id}` : "";
  const notice = renderMessage(message.template, {
    nombre: ticket.customerName,
    folio: ticketCode(ticket.id),
    enlace: tracking,
    bodega: message.business,
  });
  // Cobrado al pedir con OXXO (18.5): espera su pago; la venta la hace el servidor al aprobarse.
  const awaiting = isAwaitingOrderPayment(ticket);
  const undecided = canLink && open && !ticket.saleId && !ticket.quotationId && !awaiting;
  const delivery = ticket.fulfillment?.method === "delivery" ? ticket.fulfillment : null;
  return (
    <article
      ref={setNodeRef}
      style={
        transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined
      }
      className={`flex flex-col gap-2 rounded-lg border border-border bg-background p-3 text-sm ${
        isDragging ? "z-10 shadow-lg" : ""
      } ${movable ? "cursor-grab touch-none" : ""}`}
      {...(movable ? listeners : {})}
      {...attributes}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="font-mono font-medium text-foreground">{ticketCode(ticket.id)}</span>
        <span className="text-xs text-muted-foreground">{ago(ticket.createdAt, now)}</span>
      </div>
      <div className="flex flex-col">
        <span className="text-foreground">{ticket.customerName}</span>
        {number ? (
          <a
            href={whatsAppHref(ticket.customerPhone, notice)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex w-fit items-center gap-1 font-mono text-xs text-primary-text underline-offset-4 hover:underline"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={() =>
              canLink &&
              void logShare({
                workspaceId,
                kind: "ticket",
                docId: ticket.id,
                messageKind: "ticket",
              })
            }
          >
            <MessageCircle className="size-3.5" aria-hidden />
            {ticket.customerPhone}
          </a>
        ) : (
          <span className="font-mono text-xs text-muted-foreground">{ticket.customerPhone}</span>
        )}
        {ticket.customerEmail && (
          <a
            href={`mailto:${ticket.customerEmail}`}
            className="inline-flex w-fit items-center gap-1 text-xs text-primary-text underline-offset-4 hover:underline"
            onPointerDown={(event) => event.stopPropagation()}
          >
            <Mail className="size-3.5" aria-hidden />
            {ticket.customerEmail}
          </a>
        )}
      </div>
      <ul className="flex flex-col text-xs text-muted-foreground">
        {ticket.lines.map((line) => (
          <li key={ticketLineKey(line)} className="truncate">
            <span className="font-mono">{line.qty}</span> × {ticketLineName(line)}
          </li>
        ))}
      </ul>
      {ticket.note && <p className="text-xs text-foreground">“{ticket.note}”</p>}
      {delivery ? (
        <div className="flex flex-col gap-1.5 rounded-md bg-muted px-2 py-1.5 text-xs">
          <span className="flex items-center gap-1 font-medium text-foreground">
            <Truck className="size-3.5" aria-hidden />
            Envío ·{" "}
            <span className="font-mono">
              {delivery.feeCents === null
                ? "aparte"
                : delivery.feeCents === 0
                  ? "gratis"
                  : formatCents(delivery.feeCents)}
            </span>
          </span>
          {delivery.address && (
            <span className="text-muted-foreground">
              {delivery.address.recipient} · {delivery.address.phone} ·{" "}
              {formatAddress(delivery.address)}
              {delivery.address.references ? ` · ${delivery.address.references}` : ""}
            </span>
          )}
          {canLink && open ? (
            <div onPointerDown={(event) => event.stopPropagation()}>
              <ShippingTrackingField
                workspaceId={workspaceId}
                ticketId={ticket.id}
                value={ticket.shippingTracking}
                byName={byName}
              />
            </div>
          ) : (
            ticket.shippingTracking && (
              <span className="text-foreground">
                Guía: <span className="font-mono">{ticket.shippingTracking}</span>
              </span>
            )
          )}
        </div>
      ) : (
        ticket.orderIntentId && (
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <Store className="size-3.5" aria-hidden />
            Recoger
          </span>
        )
      )}
      {awaiting && (
        <Badge variant="outline" className="w-fit">
          <Clock />
          Esperando pago (OXXO)
        </Badge>
      )}
      {ticket.staffNote && (
        <p className="flex gap-1 text-xs text-destructive">
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {ticket.staffNote}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-foreground">{formatCents(ticket.totalCents)}</span>
        {canSeeCharge && (ticket.saleId || ticket.quotationId) && (
          <TicketCharge
            workspaceId={workspaceId}
            ticket={ticket}
            share={
              canLink && payment && ticket.status !== "cancelled"
                ? {
                    ...payment,
                    trackingUrl: origin ? `${origin}/${slug}/pedido/${ticket.id}` : null,
                  }
                : null
            }
            onlineBusiness={canLink && ticket.status !== "cancelled" ? onlineBusiness : null}
          />
        )}
      </div>
      <div className="flex flex-wrap gap-1" onPointerDown={(event) => event.stopPropagation()}>
        {movable && (
          <Select value={ticket.status} onValueChange={(next) => onMove(next as TicketStatus)}>
            <SelectTrigger className="h-8 w-full" aria-label={`Mover ${ticketCode(ticket.id)}`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TICKET_STATUSES.map((status) => (
                <SelectItem key={status} value={status}>
                  {TICKET_STATUS_LABELS[status]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {ticket.saleId && (
          <Button asChild size="sm" variant="ghost">
            <Link href={`/${slug}/ventas/${ticket.saleId}`}>
              <Receipt />
              Ver venta
            </Link>
          </Button>
        )}
        {ticket.quotationId && (
          <Button asChild size="sm" variant="ghost">
            <Link href={`/${slug}/cotizaciones/${ticket.quotationId}`}>
              <FileText />
              Ver cotización
            </Link>
          </Button>
        )}
        {/* Fase 2: el pedido trae nombre, teléfono y quizá correo; se guarda como cliente del
            lugar sin volver a capturarlos (el servidor suma la ficha si el teléfono ya existe). */}
        {canLink && (
          <CustomerFormDialog
            workspaceId={workspaceId}
            locationId={ticket.locationId}
            locationName={null}
            defaultName={ticket.customerName}
            defaultPhone={ticket.customerPhone}
            defaultEmail={ticket.customerEmail ?? ""}
            trigger={
              <Button size="sm" variant="ghost">
                <UserPlus />
                Guardar cliente
              </Button>
            }
          />
        )}
        {/* Entregados de antes de exigir la venta: todavía se les puede registrar. */}
        {!ticket.saleId && !ticket.quotationId && canLink && ticket.status === "delivered" && (
          <Button asChild size="sm" variant="outline">
            <Link href={`/${slug}/ventas/nueva?ticket=${ticket.id}`}>
              <Receipt />
              Registrar venta
            </Link>
          </Button>
        )}
      </div>
      {undecided && (
        // ¿Cotizar o vender? (Ajustes 9). Con el precio de la tienda basta la venta; la cotización
        // es para cuando hay que acordar algo antes: precio, descuento, anticipo o condiciones.
        <div
          className="flex flex-col gap-2 rounded-md border border-dashed border-border p-2"
          onPointerDown={(event) => event.stopPropagation()}
        >
          <div className="flex flex-col gap-1">
            <Button asChild size="sm">
              <Link href={`/${slug}/ventas/nueva?ticket=${ticket.id}`}>
                <Receipt />
                Vender
              </Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link href={`/${slug}/cotizaciones/nueva?ticket=${ticket.id}`}>
                <FileText />
                Generar cotización
              </Link>
            </Button>
          </div>
          <p className="text-xs leading-snug text-muted-foreground">
            Con el precio de la tienda, véndelo directo. Cotiza sólo si vas a acordar precio,
            descuento, anticipo o condiciones.
          </p>
        </div>
      )}
    </article>
  );
}

/**
 * Tablero de tickets de la tienda (§7): se arrastra entre columnas (o con "Mover a" en el
 * teléfono). Cada ubicación ve y mueve sólo los suyos, la principal también: es un lugar
 * independiente con su propia tienda (Elias, 1-dic-2026; espejo de `firestore.rules`).
 */
export function TicketsBoard() {
  const workspaceId = useCurrentWorkspaceId();
  const slug = useCurrentWorkspaceSlug();
  const router = useRouter();
  const access = useSaleAccess();
  const now = useNow();
  const byName = useSessionStore((state) => state.user?.displayName ?? state.user?.email ?? null);
  const { tickets, isLoading, error } = useTickets(
    access.locationId ? workspaceId : null,
    access.locationId,
  );
  // Fase 17: datos de pago de la ubicación activa, para compartirlos desde sus tickets.
  const uid = useCurrentUserId();
  const { role } = useActiveLocation();
  const { flags } = useWorkspaceFeatureFlags(workspaceId);
  const canReadDetails =
    flags.enablePaymentDetails &&
    access.locationId !== null &&
    canReadPaymentDetails({ locationId: access.locationId, isOwner: uid === workspaceId, role });
  const { details } = usePaymentDetails(
    canReadDetails ? workspaceId : null,
    canReadDetails ? access.locationId : null,
  );
  const { storefront } = useStorefront(
    canReadDetails ? workspaceId : null,
    canReadDetails ? access.locationId : null,
  );
  const payment =
    details?.enabled && hasPaymentMethod(details)
      ? { details, storeTitle: storefront?.title ?? access.locationName }
      : null;
  const onlineAvailable = useOnlineChargeAvailable(
    access.canSell ? workspaceId : null,
    access.locationId,
  );
  const onlineBusiness = onlineAvailable ? (storefront?.title ?? access.locationName) : null;
  // Fase 20: el aviso al cliente con el texto de la ubicación.
  const ticketTemplate = useMessageTemplate(
    access.locationId ? workspaceId : null,
    access.locationId,
    "ticket",
  );
  const business = storefront?.title ?? access.locationName;
  const [confirm, setConfirm] = useState<{
    ticket: Ticket;
    to: "delivered" | "cancelled";
  } | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    useSensor(KeyboardSensor),
  );

  const canLink = (ticket: Ticket) => access.canSell && ticket.locationId === access.locationId;
  const movable = (ticket: Ticket) =>
    !["delivered", "cancelled"].includes(ticket.status) && canLink(ticket);

  async function move(ticket: Ticket, to: TicketStatus) {
    if (!canMoveTicket(ticket.status, to) || !movable(ticket)) return;
    if (to === "delivered" || to === "cancelled") {
      setConfirm({ ticket, to });
      return;
    }
    try {
      await moveTicket(workspaceId, ticket.id, to, byName);
      // Fase 2: "listo" le avisa al cliente por correo, si dejó uno (lo decide el servidor).
      if (to === "ready") requestPushNotice(workspaceId, "ticket-status", ticket.id);
    } catch {
      toast.error("No se pudo mover el ticket");
    }
  }

  function onDragEnd(event: DragEndEvent) {
    const ticket = tickets.find((candidate) => candidate.id === event.active.id);
    const to = event.over?.id as TicketStatus | undefined;
    if (ticket && to) void move(ticket, to);
  }

  if (!access.locationId) return null;

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Pedidos en línea</h1>
        <p className="text-sm text-muted-foreground">
          {access.locationName} · lo que piden en su tienda en línea
        </p>
      </div>
      <div className="flex gap-3 rounded-xl border border-border bg-muted/40 p-3 text-sm">
        <Info className="mt-0.5 size-4 shrink-0 text-primary-text" aria-hidden />
        <div className="flex flex-col gap-1">
          <p className="font-medium text-foreground">
            Aquí sólo están los pedidos de la tienda de {access.locationName}.
          </p>
          <p className="text-muted-foreground">
            Cada {access.atMain ? "punto" : "lugar"} atiende, vende, entrega y cancela los pedidos y
            las ventas de su propia tienda desde su panel
            {access.atMain ? ": la bodega principal no los mueve" : ""}. Si tienes acceso a otra
            tienda, cámbiate de ubicación arriba para ver los suyos.
          </p>
        </div>
      </div>
      {error && <p className="text-sm text-destructive">No se pudieron cargar los tickets.</p>}
      {isLoading ? (
        <Skeleton className="h-60 w-full" />
      ) : tickets.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border p-10 text-center">
          <TicketIcon className="size-6 text-muted-foreground" aria-hidden />
          <p className="text-sm text-muted-foreground">
            Todavía no llegan pedidos. Abre la tienda en “Tienda” y comparte su enlace.
          </p>
        </div>
      ) : (
        <DndContext sensors={sensors} onDragEnd={onDragEnd}>
          <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-2">
            {TICKET_STATUSES.map((status) => {
              const all = tickets.filter((ticket) => ticket.status === status);
              const shown =
                status === "delivered" || status === "cancelled" ? all.slice(0, CLOSED_LIMIT) : all;
              return (
                <Column key={status} status={status} count={all.length}>
                  {shown.map((ticket) => (
                    <Card
                      key={ticket.id}
                      workspaceId={workspaceId}
                      ticket={ticket}
                      movable={movable(ticket)}
                      slug={slug}
                      now={now}
                      canLink={canLink(ticket)}
                      canSeeCharge={canLink(ticket)}
                      payment={payment}
                      onlineBusiness={onlineBusiness}
                      message={{ template: ticketTemplate, business }}
                      byName={byName}
                      onMove={(to) => void move(ticket, to)}
                    />
                  ))}
                </Column>
              );
            })}
          </div>
        </DndContext>
      )}
      {confirm && (
        <ConfirmTicketMoveDialog
          workspaceId={workspaceId}
          slug={slug}
          ticket={confirm.ticket}
          to={confirm.to}
          byName={byName}
          canSell={canLink(confirm.ticket)}
          onClose={() => setConfirm(null)}
          onSell={() => {
            const ticket = confirm.ticket;
            setConfirm(null);
            router.push(`/${slug}/ventas/nueva?ticket=${ticket.id}&entregar=1`);
          }}
        />
      )}
    </div>
  );
}
