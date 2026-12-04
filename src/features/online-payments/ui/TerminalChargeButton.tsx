"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  CircleAlert,
  CircleCheck,
  CircleX,
  Loader2,
  RefreshCw,
  Smartphone,
  TimerOff,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  MIN_ONLINE_CENTS,
  POINT_CHARGE_STATUS_LABELS,
  POINT_SMART_ONLY,
  usePaymentTerminal,
} from "@/entities/payment";
import { isPointChargePending, type PointCharge } from "@/entities/sale";
import { useWorkspaceFeatureFlags } from "@/entities/workspace";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
import { useNow } from "@/shared/hooks/useNow";
import { formatCents } from "@/shared/lib/format";
import { centsToInput, parsePesosInput } from "@/shared/lib/money";
import { Button } from "@/shared/ui/button";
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
import {
  cancelTerminalCharge,
  refreshTerminalCharge,
  startTerminalCharge,
} from "../api/online-payments";

type ChargeTarget = { kind: "sale" | "quotation"; id: string };

const SPRING = { type: "spring", stiffness: 380, damping: 30 } as const;
/** Cada cuánto se consulta la orden mientras el diálogo espera (por si el aviso tarda). */
const POLL_MS = 8_000;
/** La venta recién registrada que pidió "cobrar con terminal" (D-21.7). */
const PENDING_KEY = "runa-stock:terminal-charge";

/** Marca la venta para que su detalle abra el cobro con terminal al cargar (D-21.7). */
export function requestTerminalChargeOnOpen(saleId: string) {
  try {
    window.sessionStorage.setItem(PENDING_KEY, saleId);
  } catch {
    // Sin almacenamiento sólo no se abre solo: el botón sigue ahí.
  }
}

function takeRequestedCharge(targetId: string): boolean {
  try {
    if (window.sessionStorage.getItem(PENDING_KEY) !== targetId) return false;
    window.sessionStorage.removeItem(PENDING_KEY);
    return true;
  } catch {
    return false;
  }
}

/**
 * ¿Se cobra con terminal aquí? La bandera del cobro en línea y una terminal ligada a la ubicación
 * (D-21.1, D-21.2). La cuenta conectada la revisa el servidor al cobrar.
 */
export function useTerminalChargeAvailable(workspaceId: string | null, locationId: string | null) {
  const { flags } = useWorkspaceFeatureFlags(workspaceId);
  const { terminal } = usePaymentTerminal(
    flags.enableOnlinePayments ? workspaceId : null,
    flags.enableOnlinePayments ? locationId : null,
  );
  return flags.enableOnlinePayments && terminal !== null ? terminal : null;
}

/**
 * "Cobrar con terminal" (Fase 21, D-21.4 y D-21.5) en la venta y la cotización: manda el saldo (o
 * un anticipo) a la Point Smart de la ubicación y espera el resultado. El pago se asienta solo;
 * aquí nunca se registra nada a mano.
 */
export function TerminalChargeButton({
  workspaceId,
  target,
  locationId,
  balanceCents,
  pointCharge,
  size = "default",
}: {
  workspaceId: string;
  target: ChargeTarget;
  locationId: string;
  balanceCents: number;
  pointCharge: PointCharge | null;
  size?: "sm" | "default";
}) {
  const now = useNow();
  const { isOffline } = useNetworkStatus();
  const terminal = useTerminalChargeAvailable(workspaceId, locationId);
  const [open, setOpen] = useState(false);
  const [dialogKey, setDialogKey] = useState(0);
  const pending = isPointChargePending(pointCharge, now);

  // Venta recién registrada con "Registrar y cobrar con terminal": se abre sola una vez (la marca
  // se borra al leerla).
  useEffect(() => {
    if (!terminal || balanceCents < MIN_ONLINE_CENTS) return;
    const timer = window.setTimeout(() => {
      if (!takeRequestedCharge(target.id)) return;
      setDialogKey((key) => key + 1);
      setOpen(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [terminal, target.id, balanceCents]);

  if (!terminal || (!pending && balanceCents < MIN_ONLINE_CENTS)) return null;

  return (
    <>
      <Button
        size={size}
        variant={pending ? "secondary" : "outline"}
        disabled={isOffline && !pending}
        onClick={() => {
          setDialogKey((key) => key + 1);
          setOpen(true);
        }}
      >
        {pending ? <Loader2 className="animate-spin" /> : <Smartphone />}
        {pending ? "En la terminal" : "Cobrar con terminal"}
        {pending && pointCharge && (
          <span className="font-mono">{formatCents(pointCharge.amountCents)}</span>
        )}
      </Button>
      <TerminalChargeDialog
        key={dialogKey}
        open={open}
        onClose={() => setOpen(false)}
        workspaceId={workspaceId}
        target={target}
        balanceCents={balanceCents}
        pointCharge={pointCharge}
        terminalLabel={terminal.label}
      />
    </>
  );
}

function TerminalChargeDialog({
  open,
  onClose,
  workspaceId,
  target,
  balanceCents,
  pointCharge,
  terminalLabel,
}: {
  open: boolean;
  onClose: () => void;
  workspaceId: string;
  target: ChargeTarget;
  balanceCents: number;
  pointCharge: PointCharge | null;
  terminalLabel: string | null;
}) {
  const now = useNow();
  const { isOffline } = useNetworkStatus();
  const [raw, setRaw] = useState(centsToInput(balanceCents));
  const [busy, setBusy] = useState<"send" | "refresh" | "cancel" | null>(null);
  // El cobro que se mandó desde este diálogo; uno que ya esperaba también se sigue.
  const [sentIntentId, setSentIntentId] = useState<string | null>(() =>
    isPointChargePending(pointCharge, Date.now()) ? (pointCharge?.intentId ?? null) : null,
  );
  const watched = pointCharge && pointCharge.intentId === sentIntentId ? pointCharge : null;
  const waiting = isPointChargePending(watched, now);
  const expiredLocally =
    watched !== null &&
    !waiting &&
    (watched.status === "waiting" || watched.status === "check_terminal");
  const request = { workspaceId, target };

  const parsed = parsePesosInput(raw);
  const error =
    parsed === null || Number.isNaN(parsed)
      ? "Escribe un monto"
      : parsed > balanceCents
        ? `No puede ser más de lo que falta (${formatCents(balanceCents)})`
        : parsed < MIN_ONLINE_CENTS
          ? `El mínimo con terminal es ${formatCents(MIN_ONLINE_CENTS)}`
          : null;

  // Mientras espera, se consulta la orden por si el aviso del proveedor tarda.
  useEffect(() => {
    if (!open || !waiting) return;
    const timer = window.setInterval(() => {
      void refreshTerminalCharge(request).catch(() => undefined);
    }, POLL_MS);
    return () => window.clearInterval(timer);
    // `request` se arma en cada render con los mismos valores.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, waiting, workspaceId, target.kind, target.id]);

  async function send() {
    if (error || parsed === null) return;
    setBusy("send");
    try {
      const created = await startTerminalCharge({
        ...request,
        amountCents: parsed === balanceCents ? null : parsed,
      });
      setSentIntentId(created.intentId);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "No se pudo mandar a la terminal");
    } finally {
      setBusy(null);
    }
  }

  async function act(kind: "refresh" | "cancel") {
    setBusy(kind);
    try {
      await (kind === "refresh" ? refreshTerminalCharge(request) : cancelTerminalCharge(request));
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "No se pudo consultar la terminal");
    } finally {
      setBusy(null);
    }
  }

  function retry() {
    setSentIntentId(null);
    setRaw(centsToInput(balanceCents));
  }

  const view = !watched
    ? "form"
    : waiting
      ? "waiting"
      : expiredLocally
        ? "expired"
        : watched.status;

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cobrar con terminal</DialogTitle>
          <DialogDescription>
            El monto llega a {terminalLabel ?? "la terminal"} y el pago se registra solo como
            tarjeta. {POINT_SMART_ONLY}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={view}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={SPRING}
            >
              {view === "form" ? (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="terminal-charge-amount">Monto</Label>
                  <Input
                    id="terminal-charge-amount"
                    inputMode="decimal"
                    className="font-mono"
                    value={raw}
                    onChange={(event) => setRaw(event.target.value)}
                    aria-invalid={error !== null}
                  />
                  <p
                    className={error ? "text-xs text-destructive" : "text-xs text-muted-foreground"}
                  >
                    {error ??
                      `Falta ${formatCents(balanceCents)}. Puedes cobrar menos como anticipo.`}
                  </p>
                </div>
              ) : (
                watched && (
                  <ChargeStatus
                    charge={watched}
                    view={view}
                    terminalLabel={terminalLabel}
                    now={now}
                  />
                )
              )}
            </motion.div>
          </AnimatePresence>
        </DialogBody>
        <DialogFooter>
          {view === "form" ? (
            <>
              <Button variant="outline" onClick={onClose} disabled={busy !== null}>
                Cancelar
              </Button>
              <Button
                onClick={() => void send()}
                disabled={busy !== null || error !== null || isOffline}
              >
                {busy === "send" ? <Loader2 className="animate-spin" /> : <Smartphone />}
                Mandar a la terminal
              </Button>
            </>
          ) : view === "waiting" ? (
            <>
              <Button
                variant="outline"
                className="text-destructive"
                onClick={() => void act("cancel")}
                disabled={busy !== null || isOffline || watched?.cancelRequestedAt != null}
              >
                {busy === "cancel" ? <Loader2 className="animate-spin" /> : <CircleX />}
                Cancelar cobro
              </Button>
              <Button
                variant="outline"
                onClick={() => void act("refresh")}
                disabled={busy !== null || isOffline}
              >
                {busy === "refresh" ? <Loader2 className="animate-spin" /> : <RefreshCw />}
                Revisar ahora
              </Button>
            </>
          ) : view === "approved" ? (
            <Button onClick={onClose}>Listo</Button>
          ) : (
            <>
              <Button variant="outline" onClick={onClose}>
                Cerrar
              </Button>
              {balanceCents >= MIN_ONLINE_CENTS && (
                <Button onClick={retry} disabled={isOffline}>
                  <RefreshCw />
                  Volver a cobrar
                </Button>
              )}
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ChargeStatus({
  charge,
  view,
  terminalLabel,
  now,
}: {
  charge: PointCharge;
  view: string;
  terminalLabel: string | null;
  now: number;
}) {
  const minutes = Math.max(0, Math.ceil((charge.expiresAt - now) / 60_000));
  const tone =
    view === "approved"
      ? "text-primary-text"
      : view === "waiting"
        ? "text-foreground"
        : "text-destructive";
  const Icon =
    view === "approved"
      ? CircleCheck
      : view === "waiting"
        ? charge.status === "check_terminal"
          ? CircleAlert
          : Loader2
        : view === "expired"
          ? TimerOff
          : CircleX;
  const message =
    view === "waiting"
      ? charge.cancelRequestedAt
        ? "Cancelando en la terminal…"
        : charge.status === "check_terminal"
          ? "La terminal pide algo: revísala para seguir o cancela."
          : `Pide al cliente que pase, inserte o acerque su tarjeta en ${terminalLabel ?? "la terminal"}.`
      : view === "approved"
        ? "Se registró solo en esta venta."
        : view === "expired"
          ? "La terminal no recibió el pago a tiempo. Puedes volver a cobrar."
          : view === "rejected"
            ? "No se cobró nada. Pide otra tarjeta y vuelve a cobrar."
            : "No se cobró nada.";
  const title =
    view === "expired"
      ? POINT_CHARGE_STATUS_LABELS.expired
      : POINT_CHARGE_STATUS_LABELS[charge.status];

  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-border bg-muted/40 px-4 py-6 text-center">
      <Icon className={`size-8 ${tone} ${Icon === Loader2 ? "animate-spin" : ""}`} aria-hidden />
      <span className="font-mono text-3xl font-semibold text-foreground">
        {formatCents(charge.amountCents)}
      </span>
      <div className="flex flex-col gap-1" aria-live="polite">
        <span className={`text-sm font-medium ${tone}`}>{title}</span>
        <span className="text-sm text-muted-foreground">{message}</span>
        {view === "waiting" && (
          <span className="text-xs text-muted-foreground">
            Vence en <span className="font-mono">{minutes}</span> min.
          </span>
        )}
      </div>
    </div>
  );
}
