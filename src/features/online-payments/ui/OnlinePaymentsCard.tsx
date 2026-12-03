"use client";

import {
  ChevronDown,
  CreditCard,
  Lightbulb,
  Loader2,
  PlugZap,
  RefreshCw,
  Unplug,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  DISCONNECT_REASON_LABELS,
  PAYMENT_ACCOUNT_STATUS_LABELS,
  PAYMENT_PROVIDER_LABELS,
  usePaymentAccount,
  type PaymentAccount,
} from "@/entities/payment";
import { ONLINE_PAYMENTS_GUIDE_SLUG, guideModule } from "@/shared/config/guide-content";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
import { cn } from "@/shared/lib/utils";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/shared/ui/alert-dialog";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Skeleton } from "@/shared/ui/skeleton";
import { connectPaymentAccount, disconnectPaymentAccount } from "../api/online-payments";
import { CollectSettings } from "./CollectSettings";
import { SettlementsCard } from "./SettlementsCard";
import { TerminalCard } from "./TerminalCard";

const ERROR_REASONS: Record<string, string> = {
  cancelado: "Cancelaste la autorización en Mercado Pago.",
  used: "Ese enlace de conexión ya se usó. Vuelve a intentarlo.",
  expired: "La conexión tardó más de 10 minutos. Vuelve a intentarlo.",
  state: "No reconocimos la conexión. Vuelve a intentarlo desde aquí.",
  permiso: "Ya no eres admin de esta ubicación o el cobro en línea no está disponible.",
  proveedor: "Mercado Pago no aceptó la conexión. Intenta de nuevo en un momento.",
  servidor: "No pudimos guardar la conexión. Intenta de nuevo.",
};

const dateTime = new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeStyle: "short" });

/** Lee `?pago=conectado|error&motivo=…` al volver del proveedor, avisa y limpia la URL. */
function useConnectResult() {
  useEffect(() => {
    const url = new URL(window.location.href);
    const result = url.searchParams.get("pago");
    if (!result) return;
    if (result === "conectado") toast.success("Cuenta conectada: ya puedes cobrar en línea");
    else if (result === "error") {
      toast.error(ERROR_REASONS[url.searchParams.get("motivo") ?? ""] ?? ERROR_REASONS.servidor);
    }
    url.searchParams.delete("pago");
    url.searchParams.delete("motivo");
    window.history.replaceState(window.history.state, "", url.toString());
  }, []);
}

function StatusBadge({ account }: { account: PaymentAccount | null }) {
  const status = account?.status ?? "disconnected";
  return (
    <Badge
      variant={
        status === "active" ? "secondary" : status === "needs_reconnect" ? "destructive" : "outline"
      }
    >
      {PAYMENT_ACCOUNT_STATUS_LABELS[status]}
    </Badge>
  );
}

/**
 * Mercado Pago en Ajustes → Cobro (Fase 18, bloque 18.2). Lo ve sólo el admin de ESA ubicación
 * (D-P3): conecta su propia cuenta, ve con cuál y la desconecta. El dinero llega directo a su
 * cuenta; Runa Stock no cobra comisión ni lo toca.
 */
export function OnlinePaymentsCard({
  workspaceId,
  locationId,
  placeName,
}: {
  workspaceId: string;
  locationId: string;
  placeName: string;
}) {
  useConnectResult();
  const { isOffline } = useNetworkStatus();
  const { account, isLoading } = usePaymentAccount(workspaceId, locationId);
  const [busy, setBusy] = useState<"connect" | "disconnect" | null>(null);
  const connected = account !== null && account.status !== "disconnected";

  async function connect() {
    setBusy("connect");
    try {
      const { url } = await connectPaymentAccount({
        provider: "mercadopago",
        workspaceId,
        locationId,
        returnTo: window.location.href,
      });
      window.location.assign(url);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo iniciar la conexión");
      setBusy(null);
    }
  }

  async function disconnect() {
    if (!account) return;
    setBusy("disconnect");
    try {
      await disconnectPaymentAccount({ provider: account.provider, workspaceId, locationId });
      toast.success("Cuenta desconectada");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo desconectar");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="flex items-center gap-2 text-sm font-medium text-foreground">
            <CreditCard className="size-4 text-primary-text" aria-hidden />
            Cobro en línea con Mercado Pago
          </h2>
          <p className="text-xs text-muted-foreground">
            Conecta la cuenta de Mercado Pago de {placeName}. Tus clientes pagan con tarjeta o saldo
            y el dinero llega directo a tu cuenta. Runa Stock no cobra comisión ni toca el dinero;
            Mercado Pago cobra la suya.
          </p>
        </div>
        {isLoading ? <Skeleton className="h-5 w-20" /> : <StatusBadge account={account} />}
      </div>

      {isLoading ? (
        <Skeleton className="h-16 w-full" />
      ) : connected && account ? (
        <div className="flex flex-col gap-3">
          <dl className="grid gap-2 rounded-lg bg-muted px-3 py-2.5 text-xs sm:grid-cols-2">
            <div className="flex flex-col gap-0.5">
              <dt className="text-muted-foreground">Cuenta</dt>
              <dd className="truncate font-medium text-foreground">
                {account.externalLabel ?? `Usuario ${account.externalUserId}`}
                {account.provider !== "mercadopago" && (
                  <span className="text-muted-foreground">
                    {" "}
                    · {PAYMENT_PROVIDER_LABELS[account.provider]}
                  </span>
                )}
              </dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-muted-foreground">Conectada por</dt>
              <dd className="text-foreground">
                {account.connectedByName ?? "—"} ·{" "}
                <span className="font-mono">{dateTime.format(account.connectedAt)}</span>
              </dd>
            </div>
            {!account.liveMode && (
              <p className="text-muted-foreground sm:col-span-2">
                Cuenta de prueba: los cobros no son dinero real.
              </p>
            )}
          </dl>
          {account.status === "active" && (
            <CollectSettings
              key={`${account.collectAt}-${account.acceptDelayed}`}
              workspaceId={workspaceId}
              locationId={locationId}
              account={account}
            />
          )}
          {account.status === "active" && (
            <>
              <TerminalCard workspaceId={workspaceId} locationId={locationId} />
              <SettlementsCard workspaceId={workspaceId} locationId={locationId} />
            </>
          )}
          {account.provider === "fake" && (
            <p className="rounded-lg border border-border px-3 py-2 text-xs text-muted-foreground">
              Esta conexión es del simulador de pruebas: sólo cobra corriendo la app en local. Para
              cobrar con Mercado Pago (también con usuarios de prueba), conecta tu cuenta: lo que
              elegiste en «¿Cuándo se cobra?» se conserva.
            </p>
          )}
          {account.status === "needs_reconnect" && (
            <p className="rounded-lg border border-destructive/40 px-3 py-2 text-xs text-destructive">
              Mercado Pago ya no acepta esta conexión (la cuenta cambió su contraseña o retiró el
              permiso). Vuelve a conectarla para seguir cobrando en línea.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {(account.status === "needs_reconnect" || account.provider === "fake") && (
              <Button
                size="sm"
                onClick={() => void connect()}
                disabled={busy !== null || isOffline}
              >
                {busy === "connect" ? <Loader2 className="animate-spin" /> : <RefreshCw />}
                {account.provider === "fake" ? "Conectar Mercado Pago" : "Reconectar"}
              </Button>
            )}
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  size="sm"
                  variant="outline"
                  className="text-destructive"
                  disabled={busy !== null || isOffline}
                >
                  {busy === "disconnect" ? <Loader2 className="animate-spin" /> : <Unplug />}
                  Desconectar
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>¿Desconectar Mercado Pago?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Los enlaces de pago que ya mandaste dejan de registrarse solos y tu tienda deja
                    de cobrar en línea. Los pagos ya registrados no se tocan. Puedes volver a
                    conectar cuando quieras.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <AlertDialogAction variant="destructive" onClick={() => void disconnect()}>
                    Desconectar
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {account?.disconnectReason && account.disconnectReason !== "manual" && (
            <p className="text-xs text-muted-foreground">
              Se desconectó: {DISCONNECT_REASON_LABELS[account.disconnectReason].toLowerCase()}.
            </p>
          )}
          <Button
            className="self-start"
            onClick={() => void connect()}
            disabled={busy !== null || isOffline}
          >
            {busy === "connect" ? <Loader2 className="animate-spin" /> : <PlugZap />}
            Conectar Mercado Pago
          </Button>
        </div>
      )}

      <HowItWorks />
    </section>
  );
}

/**
 * "Cómo funciona" (§9.5): la misma página de la guía, montada dentro del panel para que el piloto
 * la lea aunque la guía pública todavía no la muestre.
 */
function HowItWorks() {
  const [open, setOpen] = useState(false);
  const guide = guideModule(ONLINE_PAYMENTS_GUIDE_SLUG);
  if (!guide) return null;
  return (
    <div className="border-t border-border pt-3">
      <button
        type="button"
        className="flex w-full items-center justify-between text-left text-xs font-medium text-foreground"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
      >
        Cómo funciona
        <ChevronDown
          className={cn("size-4 transition-transform", open && "rotate-180")}
          aria-hidden
        />
      </button>
      {open && (
        <div className="mt-3 flex flex-col gap-3">
          <ol className="flex flex-col gap-3">
            {guide.steps.map((step, index) => (
              <li key={step.title} className="flex gap-2.5">
                <span className="grid size-5 shrink-0 place-items-center rounded-full bg-muted font-mono text-[10px] text-foreground">
                  {index + 1}
                </span>
                <div className="flex flex-col gap-0.5">
                  <p className="text-xs font-medium text-foreground">{step.title}</p>
                  <p className="text-xs leading-relaxed text-muted-foreground">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
          <ul className="flex flex-col gap-1.5 rounded-lg bg-muted p-3">
            {guide.tips.map((tip) => (
              <li key={tip} className="flex items-start gap-2 text-xs text-foreground">
                <Lightbulb className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                {tip}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
