"use client";

import { ArrowLeft, Download, HandCoins, Scale } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useBranches } from "@/entities/branch";
import {
  LEDGER_ENTRY_LABELS,
  ledgerAging,
  ledgerEffect,
  useBalance,
  useLedger,
  type LedgerEntry,
} from "@/entities/ledger";
import { PAYMENT_METHOD_LABELS, useSales } from "@/entities/sale";
import { useCurrentWorkspaceId } from "@/entities/session";
import { useLedgerAccess } from "@/entities/team";
import { useTransfers } from "@/entities/transfer";
import { BranchAdjustmentDialog, BranchPaymentDialog } from "@/features/ledger";
import { useNow } from "@/shared/hooks/useNow";
import { exportToCsv } from "@/shared/lib/exportToCsv";
import { formatCents } from "@/shared/lib/format";
import { inRange, periodRange, type Period } from "@/shared/lib/periods";
import { Button } from "@/shared/ui/button";
import { PeriodSelect } from "@/shared/ui/period-select";
import { Skeleton } from "@/shared/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { Paginated } from "@/shared/ui/pagination-bar";

const DAY_MS = 24 * 60 * 60 * 1000;

function date(ms: number) {
  return new Date(ms).toLocaleDateString("es-MX", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/**
 * Estado de cuenta de un punto (§5): asignado, vendido y devuelto en el periodo, cargos, pagos y
 * ajustes del libro, saldo y antigüedad. El admin de la principal registra pagos y ajustes.
 */
export function BranchStatement({
  branchId,
  backHref,
}: {
  branchId: string;
  backHref: string | null;
}) {
  const workspaceId = useCurrentWorkspaceId();
  const access = useLedgerAccess();
  const now = useNow();
  const allowed = access.canViewAll || access.ownBranchId === branchId;
  const wid = allowed ? workspaceId : null;
  const [period, setPeriod] = useState<Period>("month");
  const range = periodRange(period, now);
  const balance = useBalance(wid, branchId);
  const { entries, isLoading } = useLedger(wid, branchId);
  const { transfers } = useTransfers(wid, branchId);
  // Las ventas del punto: su admin y el admin de la principal (ventas de la principal no las lee).
  const canReadSales = access.seesCosts || access.ownBranchId === branchId;
  const { sales } = useSales(canReadSales && now > 0 ? workspaceId : null, branchId, range.from);
  const { branches } = useBranches(access.canViewAll ? workspaceId : null);
  const [dialog, setDialog] = useState<"pay" | "adjust" | null>(null);
  const [dialogKey, setDialogKey] = useState(0);

  if (!allowed) {
    return (
      <p className="mx-auto max-w-md text-center text-sm text-muted-foreground">
        Esta cuenta la ven el admin del punto y la bodega principal.
      </p>
    );
  }

  const branchName =
    branches.find((branch) => branch.id === branchId)?.name ??
    (access.ownBranchId === branchId ? access.locationName : "Punto");
  const balanceCents = balance?.balanceCents ?? 0;
  const aging = ledgerAging(entries, now);

  // Saldo corrido del más viejo al más nuevo; se muestran los del periodo, del más nuevo.
  const withRunning = [...entries]
    .sort((a, b) => a.at - b.at)
    .reduce<Array<{ entry: LedgerEntry; running: number }>>(
      (acc, entry) => [
        ...acc,
        { entry, running: (acc.at(-1)?.running ?? 0) + ledgerEffect(entry) },
      ],
      [],
    );
  const rows = withRunning.filter(({ entry }) => inRange(entry.at, range)).reverse();
  const sum = (type: "charge" | "payment" | "adjustment") =>
    rows
      .filter(({ entry }) => entry.type === type)
      .reduce((s, { entry }) => s + entry.amountCents, 0);
  const assigned = transfers
    .filter((transfer) => transfer.status !== "draft" && transfer.status !== "cancelled")
    .filter((transfer) => inRange(transfer.sentAt, range))
    .reduce((s, transfer) => s + transfer.totalCents, 0);
  const returned = transfers
    .flatMap((transfer) => transfer.returns)
    .filter((entry) => inRange(entry.at, range))
    .reduce((s, entry) => s + entry.amountCents, 0);
  const sold = sales
    .filter((sale) => sale.status === "completed" && inRange(sale.createdAt, range))
    .reduce((s, sale) => s + sale.totalCents, 0);

  const open = (next: "pay" | "adjust") => {
    setDialogKey((key) => key + 1);
    setDialog(next);
  };

  const stats = [
    { label: "Asignado", value: formatCents(assigned) },
    { label: "Vendido por el punto", value: canReadSales ? formatCents(sold) : "—" },
    { label: "Devuelto", value: formatCents(returned) },
    { label: "Cargos", value: formatCents(sum("charge")) },
    { label: "Pagos", value: formatCents(sum("payment")) },
    { label: "Ajustes", value: formatCents(sum("adjustment")) },
  ];

  return (
    <div className="flex w-full flex-col gap-6">
      {backHref && (
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href={backHref}>
            <ArrowLeft />
            Cuentas
          </Link>
        </Button>
      )}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">{branchName}</h1>
          <p className="text-sm text-muted-foreground">
            {balanceCents >= 0 ? "Debe" : "A su favor"}{" "}
            <span className="font-mono text-2xl text-foreground">
              {formatCents(Math.abs(balanceCents))}
            </span>
            {aging.oldestUnpaidAt !== null && now > 0 && (
              <span className="ml-2">
                · lo más viejo, hace{" "}
                <span className="font-mono">
                  {Math.floor((now - aging.oldestUnpaidAt) / DAY_MS)}
                </span>{" "}
                días
              </span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {access.canWrite && (
            <>
              <Button onClick={() => open("pay")}>
                <HandCoins />
                Registrar pago
              </Button>
              <Button variant="outline" onClick={() => open("adjust")}>
                <Scale />
                Ajuste
              </Button>
            </>
          )}
          <Button
            variant="outline"
            disabled={rows.length === 0}
            onClick={() =>
              exportToCsv(
                `cuenta-${branchName}`,
                rows.map(({ entry, running }) => ({
                  fecha: date(entry.at),
                  tipo: LEDGER_ENTRY_LABELS[entry.type],
                  concepto: entry.note ?? "",
                  monto: (ledgerEffect(entry) / 100).toFixed(2),
                  saldo: (running / 100).toFixed(2),
                  por: entry.actorName ?? "",
                })),
                [
                  { key: "fecha", label: "Fecha" },
                  { key: "tipo", label: "Tipo" },
                  { key: "concepto", label: "Concepto" },
                  { key: "monto", label: "Monto" },
                  { key: "saldo", label: "Saldo" },
                  { key: "por", label: "Registró" },
                ],
              )
            }
          >
            <Download />
            CSV
          </Button>
        </div>
      </div>

      <PeriodSelect value={period} onChange={setPeriod} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {stats.map((stat) => (
          <div key={stat.label} className="rounded-xl border border-border bg-card p-3">
            <p className="text-xs text-muted-foreground">{stat.label}</p>
            <p className="font-mono text-lg text-foreground">{stat.value}</p>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-4 gap-2 text-center text-xs text-muted-foreground">
        {["0–30 días", "31–60", "61–90", "Más de 90"].map((label, index) => (
          <div key={label} className="rounded-lg bg-muted p-2">
            {label}
            <p className="font-mono text-sm text-foreground">{formatCents(aging.buckets[index])}</p>
          </div>
        ))}
      </div>

      {isLoading && <Skeleton className="h-40 w-full" />}
      {!isLoading && rows.length === 0 && (
        <p className="p-6 text-center text-sm text-muted-foreground">
          Sin movimientos en el periodo.
        </p>
      )}
      {rows.length > 0 && (
        <Paginated items={rows} resetKey={period}>
          {(page) => (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Concepto</TableHead>
                  <TableHead className="text-right">Monto</TableHead>
                  <TableHead className="text-right">Saldo</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {page.map(({ entry, running }) => (
                  <TableRow key={entry.id}>
                    <TableCell className="font-mono text-muted-foreground">
                      {date(entry.at)}
                    </TableCell>
                    <TableCell label="Concepto">
                      <div className="flex flex-col">
                        <span className="text-foreground">
                          {LEDGER_ENTRY_LABELS[entry.type]}
                          {entry.method ? ` · ${PAYMENT_METHOD_LABELS[entry.method]}` : ""}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {entry.note ?? "—"} · {entry.actorName ?? "—"}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell label="Monto" className="text-right font-mono">
                      {formatCents(ledgerEffect(entry))}
                    </TableCell>
                    <TableCell label="Saldo" className="text-right font-mono text-muted-foreground">
                      {formatCents(running)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Paginated>
      )}

      {dialog === "pay" && (
        <BranchPaymentDialog
          key={`pay-${dialogKey}`}
          workspaceId={workspaceId}
          branchId={branchId}
          branchName={branchName}
          balanceCents={balanceCents}
          open
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === "adjust" && (
        <BranchAdjustmentDialog
          key={`adjust-${dialogKey}`}
          workspaceId={workspaceId}
          branchId={branchId}
          branchName={branchName}
          open
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}
