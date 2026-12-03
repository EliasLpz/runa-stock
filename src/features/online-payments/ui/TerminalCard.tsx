"use client";

import { ChevronDown, Loader2, Search, Smartphone, Unlink } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  POINT_SMART_ONLY,
  TERMINAL_PDV_MODE,
  terminalModeLabel,
  usePaymentTerminal,
} from "@/entities/payment";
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
import {
  linkTerminal,
  listTerminals,
  unlinkTerminal,
  type ListedTerminal,
} from "../api/online-payments";

const dateTime = new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeStyle: "short" });

const STEPS = [
  {
    title: "Vincula la Point Smart a tu cuenta",
    body: "En la propia terminal, entra con la cuenta de Mercado Pago que conectaste arriba.",
  },
  {
    title: "Asígnala a una sucursal y una caja",
    body: "En la app de Mercado Pago. Sin sucursal y caja, Mercado Pago no deja conectarla a un sistema.",
  },
  {
    title: "Búscala aquí y elige «Usar esta»",
    body: "Si estaba en modo normal, Runa la pasa a modo punto de venta. Reiníciala para que tome el cambio.",
  },
  {
    title: "Cobra desde la venta o la cotización",
    body: "«Cobrar con terminal» manda el monto; el cliente paga en la terminal y el pago se registra solo como tarjeta.",
  },
];

/**
 * Terminal Point Smart de la ubicación (Fase 21, D-21.2 y D-21.3), dentro de la tarjeta de Mercado
 * Pago en Ajustes → Cobro. Sólo su admin la ve: busca las terminales de la cuenta conectada, liga
 * una (la pone en modo punto de venta) o la olvida.
 */
export function TerminalCard({
  workspaceId,
  locationId,
}: {
  workspaceId: string;
  locationId: string;
}) {
  const { isOffline } = useNetworkStatus();
  const { terminal, isLoading } = usePaymentTerminal(workspaceId, locationId);
  const [found, setFound] = useState<ListedTerminal[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [help, setHelp] = useState(false);
  const where = { workspaceId, locationId };

  async function search() {
    setBusy("search");
    try {
      const result = await listTerminals(where);
      setFound(result.terminals);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudieron buscar las terminales");
    } finally {
      setBusy(null);
    }
  }

  async function link(terminalId: string) {
    setBusy(terminalId);
    try {
      const { activated } = await linkTerminal({ ...where, terminalId });
      toast.success(
        activated
          ? "Terminal lista. Reiníciala para que entre en modo punto de venta."
          : "Terminal lista para cobrar desde Runa",
      );
      setFound(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo ligar la terminal");
    } finally {
      setBusy(null);
    }
  }

  async function unlink() {
    setBusy("unlink");
    try {
      await unlinkTerminal(where);
      toast.success("Terminal quitada");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo quitar la terminal");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-3 border-t border-border pt-3">
      <div className="flex flex-col gap-1">
        <h3 className="flex items-center gap-2 text-sm font-medium text-foreground">
          <Smartphone className="size-4 text-primary-text" aria-hidden />
          Terminal Point Smart
        </h3>
        <p className="text-xs text-muted-foreground">
          Cobra en mostrador sin teclear el monto dos veces: Runa lo manda a la terminal y el pago
          se registra solo. {POINT_SMART_ONLY}
        </p>
      </div>

      {isLoading ? (
        <Skeleton className="h-14 w-full" />
      ) : terminal ? (
        <div className="flex flex-col gap-2 rounded-lg bg-muted px-3 py-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium text-foreground">{terminal.label}</span>
            <Badge variant="secondary">{terminalModeLabel(terminal.operatingMode)}</Badge>
          </div>
          <span className="truncate font-mono text-muted-foreground">{terminal.terminalId}</span>
          <span className="text-muted-foreground">
            Ligada por {terminal.linkedByName ?? "—"} ·{" "}
            <span className="font-mono">{dateTime.format(terminal.linkedAt)}</span>
          </span>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">Todavía no hay terminal ligada aquí.</p>
      )}

      {found && (
        <ul className="flex flex-col gap-2">
          {found.length === 0 ? (
            <li className="rounded-lg border border-border px-3 py-2 text-xs text-muted-foreground">
              No encontramos terminales en esta cuenta. Revisa que la Point Smart esté vinculada a
              la cuenta conectada y asignada a una sucursal y caja en la app de Mercado Pago.
            </li>
          ) : (
            found.map((item) => {
              const current = terminal?.terminalId === item.id;
              return (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2"
                >
                  <div className="flex min-w-0 flex-col">
                    <span className="text-sm text-foreground">{item.label}</span>
                    <span className="truncate font-mono text-xs text-muted-foreground">
                      {item.id}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {terminalModeLabel(item.operatingMode)}
                      {!item.posId && " · sin caja asignada"}
                    </span>
                  </div>
                  <Button
                    size="sm"
                    variant={current ? "outline" : "default"}
                    disabled={busy !== null || isOffline || current}
                    onClick={() => void link(item.id)}
                  >
                    {busy === item.id && <Loader2 className="animate-spin" />}
                    {current
                      ? "Ligada"
                      : item.operatingMode === TERMINAL_PDV_MODE
                        ? "Usar esta"
                        : "Activar y usar"}
                  </Button>
                </li>
              );
            })
          )}
        </ul>
      )}

      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="outline"
          onClick={() => void search()}
          disabled={busy !== null || isOffline}
        >
          {busy === "search" ? <Loader2 className="animate-spin" /> : <Search />}
          {terminal ? "Cambiar terminal" : "Buscar terminales"}
        </Button>
        {terminal && (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                size="sm"
                variant="outline"
                className="text-destructive"
                disabled={busy !== null || isOffline}
              >
                {busy === "unlink" ? <Loader2 className="animate-spin" /> : <Unlink />}
                Quitar terminal
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>¿Quitar la terminal?</AlertDialogTitle>
                <AlertDialogDescription>
                  Runa deja de mandarle cobros. La terminal sigue en modo punto de venta: para
                  cobrar con ella sola, cámbiala a modo normal desde su menú de configuración.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction variant="destructive" onClick={() => void unlink()}>
                  Quitar
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </div>

      <button
        type="button"
        className="flex w-full items-center justify-between text-left text-xs font-medium text-foreground"
        onClick={() => setHelp((value) => !value)}
        aria-expanded={help}
      >
        Cómo dejarla lista
        <ChevronDown className={cn("size-4 transition-transform", help && "rotate-180")} />
      </button>
      {help && (
        <ol className="flex flex-col gap-3">
          {STEPS.map((step, index) => (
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
      )}
    </div>
  );
}
