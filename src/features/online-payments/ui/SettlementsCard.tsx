"use client";

import { Landmark, Loader2, RefreshCw, Send } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import {
  SETTLEMENT_PERIODS,
  SETTLEMENT_ROWS_LIMIT,
  settlementKindLabel,
  settlementTotals,
  useSettlementRun,
  useSettlements,
  type PaymentSettlement,
  type SettlementPeriod,
} from "@/entities/payment";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
import { formatCents } from "@/shared/lib/format";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Skeleton } from "@/shared/ui/skeleton";
import { checkSettlementReport, requestSettlementReport } from "../api/online-payments";

const date = new Intl.DateTimeFormat("es-MX", { dateStyle: "medium" });
const dateTime = new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeStyle: "short" });
const PAGE = 30;

/**
 * "Depósitos y comisiones" (Fase 22, D-22.4 a D-22.6), dentro de la tarjeta de Mercado Pago en
 * Ajustes → Cobro. Sólo el admin de la ubicación la ve: pide a Mercado Pago el reporte de dinero
 * liberado de un periodo, lo revisa cuando esté y enseña lo cobrado, la comisión, lo retenido y lo
 * que cayó a la cuenta, renglón por renglón con su folio.
 */
export function SettlementsCard({
  workspaceId,
  locationId,
}: {
  workspaceId: string;
  locationId: string;
}) {
  const { isOffline } = useNetworkStatus();
  const { run, isLoading } = useSettlementRun(workspaceId, locationId);
  const range = run?.status === "ready" ? { beginDate: run.beginDate, endDate: run.endDate } : null;
  const { settlements, isLoading: rowsLoading } = useSettlements(workspaceId, locationId, range);
  const [days, setDays] = useState<SettlementPeriod>(30);
  const [busy, setBusy] = useState<"request" | "check" | null>(null);
  const where = { workspaceId, locationId };

  async function request() {
    setBusy("request");
    try {
      await requestSettlementReport({ ...where, days });
      toast.success("Listo. Mercado Pago tarda unos minutos en armarlo: luego toca «Revisar».");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo pedir el reporte");
    } finally {
      setBusy(null);
    }
  }

  async function check() {
    setBusy("check");
    try {
      const result = await checkSettlementReport(where);
      if (result.status === "processing") {
        toast.info("Mercado Pago todavía lo está armando. Revisa en un par de minutos.");
      } else if (result.status === "failed") {
        toast.error("Mercado Pago no pudo armar el reporte. Pídelo otra vez.");
      } else {
        toast.success(
          result.rows === 0
            ? "Reporte revisado: no hubo dinero liberado en ese periodo"
            : `Reporte revisado: ${result.rows} movimientos, ${result.matchedRows} de Runa`,
        );
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo revisar el reporte");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-3 border-t border-border pt-3">
      <div className="flex flex-col gap-1">
        <h3 className="flex items-center gap-2 text-sm font-medium text-foreground">
          <Landmark className="size-4 text-primary-text" aria-hidden />
          Depósitos y comisiones
        </h3>
        <p className="text-xs text-muted-foreground">
          Cuánto se quedó Mercado Pago de comisión y qué ya cayó a tu cuenta, venta por venta. Sale
          del reporte de dinero liberado de Mercado Pago: se pide aquí y tarda unos minutos.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div
          className="flex rounded-lg border border-border p-0.5"
          role="group"
          aria-label="Periodo"
        >
          {SETTLEMENT_PERIODS.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={days === value}
              onClick={() => setDays(value)}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs",
                days === value
                  ? "bg-muted font-medium text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <span className="font-mono">{value}</span> días
            </button>
          ))}
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={() => void request()}
          disabled={busy !== null || isOffline}
        >
          {busy === "request" ? <Loader2 className="animate-spin" /> : <Send />}
          Pedir a Mercado Pago
        </Button>
        {run && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => void check()}
            disabled={busy !== null || isOffline}
          >
            {busy === "check" ? <Loader2 className="animate-spin" /> : <RefreshCw />}
            Revisar
          </Button>
        )}
      </div>

      {isLoading ? (
        <Skeleton className="h-16 w-full" />
      ) : !run ? (
        <p className="text-xs text-muted-foreground">
          Todavía no has pedido ningún reporte en esta ubicación.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-xs text-muted-foreground">
            Del <span className="font-mono">{date.format(run.beginDate)}</span> al{" "}
            <span className="font-mono">{date.format(run.endDate)}</span> · pedido por{" "}
            {run.requestedByName ?? "—"} el{" "}
            <span className="font-mono">{dateTime.format(run.requestedAt)}</span>
            {run.status === "requested" && ". Mercado Pago lo está armando: toca «Revisar»."}
            {run.status === "failed" && ". Mercado Pago no pudo armarlo: pídelo otra vez."}
          </p>
          {run.status === "ready" &&
            (rowsLoading ? (
              <Skeleton className="h-32 w-full" />
            ) : (
              <SettlementSummary rows={settlements} />
            ))}
        </div>
      )}
    </div>
  );
}

function SettlementSummary({ rows }: { rows: PaymentSettlement[] }) {
  const params = useParams<{ slug?: string }>();
  const [shown, setShown] = useState(PAGE);
  const totals = settlementTotals(rows);
  const own = rows.filter((row) => row.matched);
  const tiles: Array<{ label: string; cents: number; strong?: boolean }> = [
    { label: "Cobrado", cents: totals.grossCents },
    { label: "Comisión", cents: -totals.feeCents },
    { label: "Impuestos retenidos", cents: -totals.taxesCents },
    { label: "Neto depositado", cents: totals.netCents, strong: true },
  ];

  if (rows.length === 0) {
    return (
      <p className="rounded-lg border border-border px-3 py-2 text-xs text-muted-foreground">
        Mercado Pago no liberó dinero en ese periodo.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2">
        {tiles.map((tile) => (
          <div
            key={tile.label}
            className={cn(
              "flex flex-col gap-0.5 rounded-lg px-3 py-2",
              tile.strong ? "border border-primary/30 bg-primary/10" : "bg-muted",
            )}
          >
            <span className="text-xs text-muted-foreground">{tile.label}</span>
            <span
              className={cn(
                "font-mono text-sm",
                tile.strong ? "font-semibold text-primary-text" : "text-foreground",
              )}
            >
              {formatCents(tile.cents)}
            </span>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        <span className="font-mono">{totals.count}</span> movimientos de Runa.
        {totals.otherNetCents !== 0 && (
          <>
            {" "}
            Otros movimientos de la cuenta (ventas hechas fuera de Runa):{" "}
            <span className="font-mono">{formatCents(totals.otherNetCents)}</span>.
          </>
        )}
        {rows.length >= SETTLEMENT_ROWS_LIMIT &&
          ` Se enseñan los ${SETTLEMENT_ROWS_LIMIT} más recientes: pide un periodo más corto.`}
      </p>

      {own.length > 0 && (
        <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
          {own.slice(0, shown).map((row) => {
            const href =
              params.slug && row.target
                ? `/${params.slug}/${row.target.kind === "sale" ? "ventas" : "cotizaciones"}/${row.target.id}`
                : null;
            return (
              <li key={row.id} className="flex items-start justify-between gap-3 px-3 py-2 text-xs">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-foreground">
                    {href ? (
                      <Link href={href} className="font-mono underline-offset-2 hover:underline">
                        {row.folio ?? "Sin folio"}
                      </Link>
                    ) : (
                      <span className="font-mono">{row.folio ?? "Sin folio"}</span>
                    )}{" "}
                    · {settlementKindLabel(row.description)}
                  </span>
                  <span className="text-muted-foreground">
                    Depositado el <span className="font-mono">{date.format(row.releasedAt)}</span>
                  </span>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-0.5 font-mono">
                  <span className="text-foreground">{formatCents(row.netCents)}</span>
                  <span className="text-muted-foreground">
                    {formatCents(row.grossCents)} − {formatCents(row.feeCents + row.taxesCents)}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {own.length > shown && (
        <Button size="sm" variant="ghost" onClick={() => setShown((value) => value + PAGE)}>
          Ver más
        </Button>
      )}
    </div>
  );
}
