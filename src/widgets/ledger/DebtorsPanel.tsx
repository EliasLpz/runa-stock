"use client";

import { CircleHelp, Download, Eye, HandCoins, Wallet } from "lucide-react";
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
import { matchesSearch } from "@/shared/lib/text";
import { Button } from "@/shared/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/shared/ui/popover";
import { SearchInput } from "@/shared/ui/search-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { Skeleton } from "@/shared/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { BranchStatement } from "./BranchStatement";
import { Paginated } from "@/shared/ui/pagination-bar";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Columnas de antigüedad: días desde el cargo, no meses del calendario (Ajustes 10). */
const AGING_LABELS = ["0–30 días", "31–60 días", "61–90 días", "+90 días"] as const;

type DebtFilter = "owing" | "clear" | "all";
const DEBT_FILTERS: Record<DebtFilter, string> = {
  owing: "Sólo los que deben",
  clear: "Los que no deben",
  all: "Todos los puntos",
};

type DebtSort = "balance" | "oldest" | "name";
const DEBT_SORTS: Record<DebtSort, string> = {
  balance: "Mayor saldo",
  oldest: "Más días sin pagar",
  name: "Nombre",
};

/** Cómo leer las columnas de días: con ejemplo, porque se leían como "mes pasado" (Ajustes 10). */
function AgingHelp() {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className="text-muted-foreground">
          <CircleHelp />
          ¿Cómo leo los días?
        </Button>
      </PopoverTrigger>
      <PopoverContent className="flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2 p-4 text-sm">
        <p className="font-medium text-foreground">Antigüedad de lo que te deben</p>
        <p className="text-muted-foreground">
          Cada columna junta lo que sigue sin pagar según{" "}
          <strong className="font-medium text-foreground">cuántos días tiene el cargo</strong> (la
          asignación a crédito o lo que vendió a consignación), contados hasta hoy. No son meses del
          calendario.
        </p>
        <p className="text-muted-foreground">
          Los pagos saldan primero lo más viejo. «Más viejo» son los días del cargo más antiguo que
          sigue sin pagar.
        </p>
        <p className="rounded-lg bg-muted p-2 text-muted-foreground">
          Ejemplo: debe <span className="font-mono text-foreground">$68,000</span>, con{" "}
          <span className="font-mono text-foreground">$19,000</span> en 0–30 y{" "}
          <span className="font-mono text-foreground">$49,000</span> en 31–60. Quiere decir que
          $19,000 son de cargos de los últimos 30 días y $49,000 de cargos que tienen entre 31 y 60
          días, aunque se hayan hecho este mismo mes.
        </p>
      </PopoverContent>
    </Popover>
  );
}

/**
 * "Quién me debe" (§5): saldo de cada punto con su antigüedad (FIFO). En un punto, su admin ve
 * directamente su estado de cuenta. Cada fila lleva sus acciones a la vista (sexta tanda: el
 * detalle no se descubría si no se le daba clic al nombre): ver el estado de cuenta y, para el
 * admin de la principal, registrar un pago sin salir de la lista. Con muchos puntos (Ajustes 10) se
 * busca, se ordena y por omisión sólo salen los que deben.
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
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<DebtFilter>("owing");
  const [sort, setSort] = useState<DebtSort>("balance");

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
    .filter((row) => row.balanceCents !== 0 || row.branch.status === "active");
  const total = rows.reduce((sum, row) => sum + Math.max(0, row.balanceCents), 0);
  const owingCount = rows.filter((row) => row.balanceCents > 0).length;
  const visible = rows
    .filter((row) =>
      filter === "owing" ? row.balanceCents > 0 : filter === "clear" ? row.balanceCents <= 0 : true,
    )
    .filter((row) => matchesSearch(search, [row.branch.name, row.branch.contactName]))
    .sort((a, b) => {
      if (sort === "name") return a.branch.name.localeCompare(b.branch.name, "es");
      if (sort === "oldest") {
        return (b.days ?? -1) - (a.days ?? -1) || b.balanceCents - a.balanceCents;
      }
      return b.balanceCents - a.balanceCents;
    });

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Quién me debe</h1>
          <p className="text-sm text-muted-foreground">
            Te deben <span className="font-mono text-lg text-foreground">{formatCents(total)}</span>
            {owingCount > 0 && (
              <>
                {" "}
                · <span className="font-mono">{owingCount}</span>{" "}
                {owingCount === 1 ? "punto" : "puntos"}
              </>
            )}
          </p>
        </div>
        <Button
          variant="outline"
          disabled={visible.length === 0}
          onClick={() =>
            exportToCsv(
              "quien-me-debe",
              visible.map((row) => ({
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
                { key: "d0_30", label: "Cargos de 0-30 días" },
                { key: "d31_60", label: "Cargos de 31-60 días" },
                { key: "d61_90", label: "Cargos de 61-90 días" },
                { key: "d90", label: "Cargos de más de 90 días" },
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
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Buscar punto o encargado"
            label="Buscar punto"
          />
          <Select value={filter} onValueChange={(next) => setFilter(next as DebtFilter)}>
            <SelectTrigger className="w-full sm:w-48" aria-label="Quiénes">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(DEBT_FILTERS) as DebtFilter[]).map((option) => (
                <SelectItem key={option} value={option}>
                  {DEBT_FILTERS[option]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={sort} onValueChange={(next) => setSort(next as DebtSort)}>
            <SelectTrigger className="w-full sm:w-48" aria-label="Ordenar por">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(DEBT_SORTS) as DebtSort[]).map((option) => (
                <SelectItem key={option} value={option}>
                  {DEBT_SORTS[option]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="sm:ml-auto">
            <AgingHelp />
          </div>
        </div>
      )}
      {rows.length > 0 && visible.length === 0 && (
        <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          {filter === "owing" && !search
            ? "Ningún punto te debe."
            : "Ningún punto coincide con la búsqueda o el filtro."}
        </p>
      )}
      {visible.length > 0 && (
        <Paginated items={visible} resetKey={`${search}|${filter}|${sort}`}>
          {(page) => (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Punto</TableHead>
                  <TableHead className="text-right">Saldo</TableHead>
                  {AGING_LABELS.map((label) => (
                    <TableHead key={label} className="text-right">
                      {label}
                    </TableHead>
                  ))}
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
                        label={AGING_LABELS[index]}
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
