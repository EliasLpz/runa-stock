"use client";

import { Download, Eye, HandCoins, Wallet } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useBranches } from "@/entities/branch";
import { ledgerAging, useBalances, useLedger } from "@/entities/ledger";
import { useCurrentWorkspaceId, useCurrentWorkspaceSlug } from "@/entities/session";
import { useLedgerAccess } from "@/entities/team";
import { BranchPaymentDialog } from "@/features/ledger";
import { useNow } from "@/shared/hooks/useNow";
import { exportToCsv } from "@/shared/lib/exportToCsv";
import { formatCents } from "@/shared/lib/format";
import { Button } from "@/shared/ui/button";
import { Skeleton } from "@/shared/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { BranchStatement } from "./BranchStatement";
import { Paginated } from "@/shared/ui/pagination-bar";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * "Quién me debe" (§5): saldo de cada punto con su antigüedad (FIFO). En un punto, su admin ve
 * directamente su estado de cuenta. Cada fila lleva sus acciones a la vista (sexta tanda: el
 * detalle no se descubría si no se le daba clic al nombre): ver el estado de cuenta y, para el
 * admin de la principal, registrar un pago sin salir de la lista.
 */
export function DebtorsPanel() {
  const workspaceId = useCurrentWorkspaceId();
  const slug = useCurrentWorkspaceSlug();
  const access = useLedgerAccess();
  const now = useNow();
  const wid = access.canViewAll ? workspaceId : null;
  const { balances, isLoading } = useBalances(wid);
  const { entries } = useLedger(wid, null);
  const { branches } = useBranches(wid);
  const [paying, setPaying] = useState<{ id: string; name: string; balanceCents: number } | null>(
    null,
  );

  if (access.ownBranchId) return <BranchStatement branchId={access.ownBranchId} backHref={null} />;
  if (!access.canViewAll) {
    return (
      <p className="mx-auto max-w-md text-center text-sm text-muted-foreground">
        La cuenta corriente la ven admin y ventas de la principal, y el admin de cada punto.
      </p>
    );
  }

  const rows = branches
    .map((branch) => {
      const aging = ledgerAging(
        entries.filter((entry) => entry.branchId === branch.id),
        now,
      );
      const balance = balances.find((candidate) => candidate.branchId === branch.id);
      return {
        branch,
        balanceCents: balance?.balanceCents ?? 0,
        aging,
        days:
          aging.oldestUnpaidAt !== null && now > 0
            ? Math.floor((now - aging.oldestUnpaidAt) / DAY_MS)
            : null,
      };
    })
    .filter((row) => row.balanceCents !== 0 || row.branch.status === "active")
    .sort((a, b) => b.balanceCents - a.balanceCents);
  const total = rows.reduce((sum, row) => sum + Math.max(0, row.balanceCents), 0);

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Quién me debe</h1>
          <p className="text-sm text-muted-foreground">
            Te deben <span className="font-mono text-lg text-foreground">{formatCents(total)}</span>
          </p>
        </div>
        <Button
          variant="outline"
          disabled={rows.length === 0}
          onClick={() =>
            exportToCsv(
              "quien-me-debe",
              rows.map((row) => ({
                punto: row.branch.name,
                saldo: (row.balanceCents / 100).toFixed(2),
                d0_30: (row.aging.buckets[0] / 100).toFixed(2),
                d31_60: (row.aging.buckets[1] / 100).toFixed(2),
                d61_90: (row.aging.buckets[2] / 100).toFixed(2),
                d90: (row.aging.buckets[3] / 100).toFixed(2),
                dias: row.days ?? "",
              })),
              [
                { key: "punto", label: "Punto" },
                { key: "saldo", label: "Saldo" },
                { key: "d0_30", label: "0-30 días" },
                { key: "d31_60", label: "31-60" },
                { key: "d61_90", label: "61-90" },
                { key: "d90", label: "Más de 90" },
                { key: "dias", label: "Días del cargo más viejo" },
              ],
            )
          }
        >
          <Download />
          CSV
        </Button>
      </div>

      {isLoading && <Skeleton className="h-40 w-full" />}
      {!isLoading && rows.length === 0 && (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border p-10 text-center">
          <Wallet className="size-6 text-muted-foreground" aria-hidden />
          <p className="text-sm text-muted-foreground">Todavía no hay puntos con cuenta.</p>
        </div>
      )}
      {rows.length > 0 && (
        <Paginated items={rows}>
          {(page) => (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Punto</TableHead>
                  <TableHead className="text-right">Saldo</TableHead>
                  <TableHead className="text-right">0–30</TableHead>
                  <TableHead className="text-right">31–60</TableHead>
                  <TableHead className="text-right">61–90</TableHead>
                  <TableHead className="text-right">+90</TableHead>
                  <TableHead className="text-right">Más viejo</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {page.map((row) => (
                  <TableRow key={row.branch.id}>
                    <TableCell>
                      <Link
                        href={`/${slug}/cuentas/${row.branch.id}`}
                        className="font-medium text-foreground hover:underline"
                      >
                        {row.branch.name}
                      </Link>
                    </TableCell>
                    <TableCell label="Saldo" className="text-right font-mono text-foreground">
                      {formatCents(row.balanceCents)}
                    </TableCell>
                    {row.aging.buckets.map((cents, index) => (
                      <TableCell
                        key={index}
                        label={["0–30", "31–60", "61–90", "+90"][index]}
                        className="text-right font-mono text-muted-foreground"
                      >
                        {cents > 0 ? formatCents(cents) : "—"}
                      </TableCell>
                    ))}
                    <TableCell
                      label="Más viejo"
                      className="text-right font-mono text-muted-foreground"
                    >
                      {row.days !== null ? `${row.days} d` : "—"}
                    </TableCell>
                    <TableCell label="Acciones" className="text-right">
                      <div className="flex flex-wrap justify-end gap-1">
                        <Button asChild size="sm" variant="outline">
                          <Link href={`/${slug}/cuentas/${row.branch.id}`}>
                            <Eye />
                            Estado de cuenta
                          </Link>
                        </Button>
                        {access.canWrite && (
                          <Button
                            size="sm"
                            variant={row.balanceCents > 0 ? "default" : "ghost"}
                            onClick={() =>
                              setPaying({
                                id: row.branch.id,
                                name: row.branch.name,
                                balanceCents: row.balanceCents,
                              })
                            }
                          >
                            <HandCoins />
                            Registrar pago
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Paginated>
      )}
      {paying && (
        <BranchPaymentDialog
          key={paying.id}
          workspaceId={workspaceId}
          branchId={paying.id}
          branchName={paying.name}
          balanceCents={paying.balanceCents}
          open
          onClose={() => setPaying(null)}
        />
      )}
    </div>
  );
}
