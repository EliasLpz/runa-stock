import {
  ArrowLeft,
  BadgeCheck,
  CheckCircle2,
  Clock,
  CreditCard,
  HandCoins,
  PartyPopper,
  Store,
  Truck,
  XCircle,
} from "lucide-react";
import type { PaymentDetails } from "@/entities/payment-details/model/schema";
import { PaymentDetailsView } from "@/entities/payment-details/ui/PaymentDetailsView";
import type { PdfBrand } from "@/entities/pdf-settings";
import { formatAddress, type TicketFulfillment } from "@/entities/storefront/model/fulfillment";
import {
  TICKET_PUBLIC_LABELS,
  ticketCode,
  ticketLineKey,
  ticketLineName,
  type TicketLine,
  type TicketStatus,
} from "@/entities/ticket/model/schema";
import { OrderShareActions } from "@/features/storefront";
import { formatCents } from "@/shared/lib/format";
import { PoweredBy } from "@/shared/ui/powered-by";
import { OrderAutoRefresh } from "./OrderAutoRefresh";

const STEPS: TicketStatus[] = ["new", "in_progress", "ready", "delivered"];

export type TrackingPayment =
  | {
      show: "details";
      balanceCents: number;
      details: Pick<
        PaymentDetails,
        "holder" | "bank" | "clabe" | "cardNumber" | "payLinkUrl" | "instructions"
      >;
    }
  | { show: "paid"; totalCents: number };

/**
 * "Cómo pagar" (Fase 17, D-17.4): el saldo de la venta o cotización que el punto ya confirmó, no
 * el total orientativo, y los datos de pago de esa ubicación. Con el saldo en 0, "Pagado".
 */
function HowToPay({
  payment,
  code,
  storeTitle,
}: {
  payment: TrackingPayment;
  code: string;
  storeTitle: string;
}) {
  if (payment.show === "paid") {
    return (
      <section className="flex items-center gap-3 rounded-xl border border-border bg-card p-4">
        <BadgeCheck className="size-5 shrink-0 text-primary-text" aria-hidden />
        <div className="flex flex-col">
          <p className="font-medium text-foreground">Pagado</p>
          <p className="text-sm text-muted-foreground">
            {storeTitle} registró tu pago de{" "}
            <span className="font-mono">{formatCents(payment.totalCents)}</span>.
          </p>
        </div>
      </section>
    );
  }
  return (
    <section className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <h2 className="flex items-center gap-2 font-medium text-foreground">
          <HandCoins className="size-5 text-primary-text" aria-hidden />
          Cómo pagar
        </h2>
        <div className="flex flex-col items-end">
          <span className="text-xs text-muted-foreground">Por pagar</span>
          <span className="font-mono text-lg font-semibold text-foreground">
            {formatCents(payment.balanceCents)}
          </span>
        </div>
      </div>
      <PaymentDetailsView details={payment.details} />
      <p className="text-xs text-muted-foreground">
        Usa el folio <span className="font-mono text-foreground">{code}</span> como concepto. El
        pago es directo a {storeTitle}: ellos lo confirman al verlo en su banco y aquí cambia a
        “Pagado”.
      </p>
    </section>
  );
}

export type TrackingOnline = { url: string; amountCents: number };
export type TrackingPayReturn = "approved" | "pending" | "rejected" | "expired";

const PAY_RETURN: Record<TrackingPayReturn, { title: string; text: string }> = {
  approved: {
    title: "Recibimos tu pago",
    text: "Mercado Pago lo está confirmando; en unos momentos aquí cambia a “Pagado”.",
  },
  pending: {
    title: "Tu pago está en proceso",
    text: "Cuando Mercado Pago lo acredite, aquí cambia a “Pagado”.",
  },
  rejected: {
    title: "El pago no pasó",
    text: "No se cobró nada. Puedes intentar de nuevo con otra tarjeta.",
  },
  expired: {
    title: "La ficha de pago venció",
    text: "No se cobró nada y el pedido se canceló. Puedes volver a pedir en la tienda.",
  },
};

/** Aviso al volver de pagar (sólo orienta: lo que vale es lo que confirma el proveedor). */
function PayReturnNote({ result }: { result: TrackingPayReturn }) {
  const Icon = result === "approved" ? CheckCircle2 : result === "pending" ? Clock : XCircle;
  // (expired y rejected comparten ícono)
  const copy = PAY_RETURN[result];
  return (
    <section
      role="status"
      className={
        result === "rejected" || result === "expired"
          ? "flex items-start gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4"
          : "flex items-start gap-3 rounded-xl border border-border bg-card p-4"
      }
    >
      <Icon
        className={
          result === "rejected" || result === "expired"
            ? "mt-0.5 size-5 shrink-0 text-destructive"
            : "mt-0.5 size-5 shrink-0 text-primary-text"
        }
        aria-hidden
      />
      <div className="flex flex-col">
        <p className="font-medium text-foreground">{copy.title}</p>
        <p className="text-sm text-muted-foreground">{copy.text}</p>
      </div>
    </section>
  );
}

/**
 * "Pagar $X en línea" (Fase 18): el enlace que generó el punto con su cuenta de Mercado Pago. El
 * dinero llega directo a la tienda; Runa Stock no lo recibe.
 */
function PayOnline({ online, storeTitle }: { online: TrackingOnline; storeTitle: string }) {
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
      <a
        href={online.url}
        rel="noopener noreferrer"
        className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-primary px-4 font-medium text-primary-foreground transition-colors hover:bg-primary/90"
      >
        <CreditCard className="size-5" aria-hidden />
        Pagar <span className="font-mono">{formatCents(online.amountCents)}</span> en línea
      </a>
      <p className="text-xs text-muted-foreground">
        Pagas en Mercado Pago con tarjeta o saldo y el dinero llega directo a {storeTitle}. Aquí
        cambia a “Pagado” en cuanto se acredite.
      </p>
    </section>
  );
}

/**
 * Entrega (Fase 18.4): recoger o envío con la dirección que dejó, y la paquetería y guía cuando el
 * punto la anota.
 */
function DeliveryInfo({
  fulfillment,
  tracking,
  storeTitle,
}: {
  fulfillment: TicketFulfillment;
  tracking: string | null;
  storeTitle: string;
}) {
  const delivery = fulfillment.method === "delivery";
  return (
    <section className="flex items-start gap-3 rounded-xl border border-border bg-card p-4 text-sm">
      {delivery ? (
        <Truck className="mt-0.5 size-5 shrink-0 text-primary-text" aria-hidden />
      ) : (
        <Store className="mt-0.5 size-5 shrink-0 text-primary-text" aria-hidden />
      )}
      <div className="flex min-w-0 flex-col gap-1">
        <p className="font-medium text-foreground">{delivery ? "Envío a domicilio" : "Recoger"}</p>
        {delivery && fulfillment.address && (
          <p className="text-muted-foreground">
            {fulfillment.address.recipient} · {formatAddress(fulfillment.address)}
          </p>
        )}
        {delivery && fulfillment.costMode === "separate" && (
          <p className="text-muted-foreground">
            El costo del envío lo arreglas con {storeTitle}; no va en este total.
          </p>
        )}
        {tracking && (
          <p className="text-foreground">
            Paquetería y guía: <span className="font-mono">{tracking}</span>
          </p>
        )}
      </div>
    </section>
  );
}

/** Pedido cobrado al pedir con OXXO o efectivo: espera el pago (hasta 3 días). */
function AwaitingPayment({ url }: { url: string | null }) {
  return (
    <section className="flex items-start gap-3 rounded-xl border border-border bg-card p-4 text-sm">
      <Clock className="mt-0.5 size-5 shrink-0 text-primary-text" aria-hidden />
      <div className="flex flex-col gap-1">
        <p className="font-medium text-foreground">Esperando tu pago</p>
        <p className="text-muted-foreground">
          Paga con tu ficha de OXXO o efectivo. Cuando Mercado Pago lo acredite, preparamos tu
          pedido. Si la ficha vence sin pagarse, el pedido se cancela solo.
        </p>
        {url && (
          <a
            href={url}
            rel="noopener noreferrer"
            className="text-primary-text underline-offset-4 hover:underline"
          >
            Ver mi ficha de pago
          </a>
        )}
      </div>
    </section>
  );
}

/**
 * El pedido que se paga al pedir pero cuyo ticket todavía no existe (Fase 18.5). Tres casos:
 * - Mercado Pago dijo aprobado o en proceso: "confirmando", y se vuelve a preguntar 2 minutos.
 * - Regresó sin resultado (cerró o le dio "volver" sin pagar; Mercado Pago manda `status=null`):
 *   "no terminaste de pagar", con pagar ahora y volver a la tienda. No se recarga.
 * - Rechazado o vencido: el aviso, reintentar si el enlace sigue vivo y volver a la tienda.
 */
export function OrderProcessing({
  storeTitle,
  ticketId,
  result,
  retryUrl,
  storeHref,
}: {
  storeTitle: string;
  ticketId: string;
  result: TrackingPayReturn | null;
  retryUrl: string | null;
  /** La tienda de donde salió el pedido (relativa a esta página). */
  storeHref: string;
}) {
  const failed = result === "rejected" || result === "expired";
  const waiting = result === "approved" || result === "pending";
  const unpaid = result === null;
  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-6 px-4 py-10">
      <div className="flex flex-col gap-1">
        <p className="text-sm text-muted-foreground">{storeTitle}</p>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Pedido <span className="font-mono">{ticketCode(ticketId)}</span>
        </h1>
      </div>
      {failed && <PayReturnNote result={result} />}
      {waiting && (
        <section
          role="status"
          className="flex items-start gap-3 rounded-xl border border-border bg-card p-4"
        >
          <Clock className="mt-0.5 size-5 shrink-0 text-primary-text" aria-hidden />
          <div className="flex flex-col gap-1">
            <p className="font-medium text-foreground">Estamos confirmando tu pago</p>
            <p className="text-sm text-muted-foreground">
              En cuanto Mercado Pago lo confirme, aquí aparece tu pedido. Esta página se actualiza
              sola.
            </p>
            <OrderAutoRefresh slowText="Está tardando más de lo normal. Si ya te cobraron, tu pedido aparece aquí en cuanto Mercado Pago avise; puedes volver más tarde a este mismo enlace." />
          </div>
        </section>
      )}
      {unpaid && (
        <section
          role="status"
          className="flex items-start gap-3 rounded-xl border border-border bg-card p-4"
        >
          <CreditCard className="mt-0.5 size-5 shrink-0 text-primary-text" aria-hidden />
          <div className="flex flex-col gap-1">
            <p className="font-medium text-foreground">No terminaste de pagar</p>
            <p className="text-sm text-muted-foreground">
              Tu pedido se manda a la tienda hasta que se pague.{" "}
              {retryUrl
                ? "Puedes pagarlo ahora o volver a la tienda."
                : "El enlace de pago ya no sirve: vuelve a la tienda para pedir otra vez."}
            </p>
          </div>
        </section>
      )}
      <div className="flex flex-col gap-2">
        {(failed || unpaid) && retryUrl && (
          <a
            href={retryUrl}
            rel="noopener noreferrer"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-primary px-4 font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            <CreditCard className="size-5" aria-hidden />
            {unpaid ? "Pagar ahora" : "Intentar de nuevo"}
          </a>
        )}
        <a
          href={storeHref}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-border px-4 font-medium text-foreground transition-colors hover:bg-muted"
        >
          <ArrowLeft className="size-5" aria-hidden />
          Volver a la tienda
        </a>
        {unpaid && retryUrl && (
          <a
            href={ticketId}
            className="self-center text-sm text-muted-foreground underline-offset-4 hover:underline"
          >
            Ya pagué: revisar otra vez
          </a>
        )}
      </div>
      <PoweredBy className="pt-4" />
    </div>
  );
}

/**
 * Seguimiento público de un ticket: en qué va y qué se pidió (sin notas internas). Desde Ajustes 9
 * trae el PDF del pedido y el enlace para mandárselo por WhatsApp: quien cerraba esta pantalla ya
 * no tenía cómo saber en qué iba su pedido. Recién pedido (`justPlaced`) lo dice arriba.
 */
export function TicketTracking({
  ticketId,
  status,
  storeTitle,
  whatsapp,
  lines,
  totalCents,
  customerName,
  createdAt,
  brand,
  justPlaced = false,
  payment = null,
  online = null,
  payReturn = null,
  fulfillment = null,
  shippingTracking = null,
  awaitingPayment = null,
  paidOnOrder = false,
}: {
  ticketId: string;
  status: TicketStatus;
  storeTitle: string;
  whatsapp: string | null;
  lines: TicketLine[];
  totalCents: number;
  customerName: string | null;
  createdAt: number | null;
  brand: PdfBrand;
  justPlaced?: boolean;
  /** Fase 17: datos de pago o "Pagado"; `null` si no aplica (D-17.4). */
  payment?: TrackingPayment | null;
  /** Fase 18: enlace vigente para pagar en línea. */
  online?: TrackingOnline | null;
  /** Fase 18: al volver de pagar, qué dijo el proveedor (sólo orienta). */
  payReturn?: TrackingPayReturn | null;
  /** Fase 18.4: recoger o envío. */
  fulfillment?: TicketFulfillment | null;
  shippingTracking?: string | null;
  /** Fase 18.5: pedido con OXXO esperando su pago (con la liga a la ficha, si sigue viva). */
  awaitingPayment?: { url: string | null } | null;
  /** Fase 18.5: se cobró al pedir (el total ya es el final, no "estimado"). */
  paidOnOrder?: boolean;
}) {
  const delivery = fulfillment?.method === "delivery";
  const shippingCents = delivery ? (fulfillment?.feeCents ?? null) : null;
  const reached = STEPS.indexOf(status);
  const code = ticketCode(ticketId);
  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-6 px-4 py-10">
      {justPlaced && (
        <div className="flex gap-3 rounded-xl border border-border bg-card p-4 text-sm">
          <PartyPopper className="mt-0.5 size-5 shrink-0 text-primary-text" aria-hidden />
          <div className="flex flex-col gap-1">
            <p className="font-medium text-foreground">¡Recibimos tu pedido!</p>
            <p className="text-muted-foreground">
              Guarda el PDF o mándate el enlace por WhatsApp: con él ves en qué va tu pedido aunque
              cierres esta página.
            </p>
          </div>
        </div>
      )}
      <div className="flex flex-col gap-1">
        <p className="text-sm text-muted-foreground">{storeTitle}</p>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Pedido <span className="font-mono">{code}</span>
        </h1>
        <p className="text-foreground">
          {awaitingPayment
            ? "Esperando tu pago"
            : status === "ready" && delivery
              ? "En camino"
              : TICKET_PUBLIC_LABELS[status]}
        </p>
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
              {step === "ready" && delivery ? "En camino" : TICKET_PUBLIC_LABELS[step]}
            </li>
          ))}
        </ol>
      )}
      {awaitingPayment && status !== "cancelled" && <AwaitingPayment url={awaitingPayment.url} />}
      {payReturn && payment?.show !== "paid" && !awaitingPayment && (
        <PayReturnNote result={payReturn} />
      )}
      {online && payment?.show !== "paid" && <PayOnline online={online} storeTitle={storeTitle} />}
      {payment && <HowToPay payment={payment} code={code} storeTitle={storeTitle} />}
      <ul className="flex flex-col gap-2">
        {lines.map((line) => (
          <li
            key={ticketLineKey(line)}
            className="flex justify-between gap-2 rounded-lg border border-border bg-card p-3 text-sm"
          >
            <span className="text-foreground">
              <span className="font-mono">{line.qty}</span> × {ticketLineName(line)}
            </span>
            <span className="font-mono text-muted-foreground">
              {line.priceCents !== null ? formatCents(line.qty * line.priceCents) : "—"}
            </span>
          </li>
        ))}
      </ul>
      {shippingCents !== null && (
        <p className="flex justify-between gap-2 px-3 text-sm text-muted-foreground">
          <span>Envío</span>
          <span className="font-mono">
            {shippingCents > 0 ? formatCents(shippingCents) : "Gratis"}
          </span>
        </p>
      )}
      <p className="text-right text-sm text-muted-foreground">
        {paidOnOrder ? "Total" : "Total estimado"}{" "}
        <span className="font-mono text-lg text-foreground">{formatCents(totalCents)}</span>
      </p>
      {!paidOnOrder && (
        <p className="text-xs text-muted-foreground">
          Es el total con los precios de la tienda al pedir, antes de cualquier cambio. {storeTitle}{" "}
          se pondrá en contacto contigo para confirmar el precio final y la entrega.
        </p>
      )}
      {fulfillment && (
        <DeliveryInfo
          fulfillment={fulfillment}
          tracking={shippingTracking}
          storeTitle={storeTitle}
        />
      )}
      <OrderShareActions
        order={{
          code,
          storeTitle,
          customerName,
          createdAt,
          lines,
          totalCents,
          whatsapp,
          brand,
        }}
      />
      <PoweredBy className="pt-4" />
    </div>
  );
}
