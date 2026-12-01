"use client";

import { Eye, Plus, Receipt } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useCurrentWorkspaceId, useCurrentWorkspaceSlug } from "@/entities/session";
import {
  saleBalanceCents,
  SALE_ORIGIN_LABELS,
  saleMatchesSearch,
  SALE_STATUS_LABELS,
  SALES_PAGE_SIZE,
  useSales,
  SellModeHint,
} from "@/entities/sale";
import { useSaleAccess } from "@/entities/team";
import { useWorkspace } from "@/entities/workspace";
import { SaleNoteActions } from "@/features/sales";
import { useNow } from "@/shared/hooks/useNow";
import { formatCents } from "@/shared/lib/format";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { FilterSelect, FILTER_ALL } from "@/shared/ui/filter-select";
import { SearchInput } from "@/shared/ui/search-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { Skeleton } from "@/shared/ui/skeleton";
import {
  Table,
  TableActionsCell,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/table";
import { Paginated } from "@/shared/ui/pagination-bar";

const ALL = FILTER_ALL;
const DAY_MS = 24 * 60 * 60 * 1000;
const RANGES = [
  { value: "1", label: "Hoy" },
  { value: "7", label: "7 días" },
  { value: "30", label: "30 días" },
  { value: "90", label: "90 días" },
];

/** Inicio del día local de hace `days - 1` días: estable durante el día (no re-suscribe). */
function sinceOf(now: number, days: number) {
  if (now === 0) return 0;
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  return start.getTime() - (days - 1) * DAY_MS;
}

function when(ms: number) {
  return new Date(ms).toLocaleString("es-MX", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Ventas de la ubicación activa, con filtros por fecha y vendedor. */
export function SalesPanel() {
  const workspaceId = useCurrentWorkspaceId();
  const slug = useCurrentWorkspaceSlug();
  const access = useSaleAccess();
  const now = useNow();
  const { workspace } = useWorkspace(workspaceId);
  const business = workspace?.name ?? "Runa Stock";
  const [range, setRange] = useState("1");
  const [seller, setSeller] = useState(ALL);
  const [query, setQuery] = useState("");
  const since = sinceOf(now, Number(range));
  const { sales, isLoading, error } = useSales(
    access.canSell && now > 0 ? workspaceId : null,
    access.locationId,
    since,
  );

  if (!access.canSell) {
    return (
      <p className="mx-auto max-w-md text-center text-sm text-muted-foreground">
        Las ventas las ven admin y ventas de cada ubicación.
      </p>
    );
  }

  const sellers = [...new Map(sales.map((sale) => [sale.soldBy, sale.soldByName ?? "—"]))];
  const rows = sales.filter(
    (sale) => (seller === ALL || sale.soldBy === seller) && saleMatchesSearch(sale, query),
  );
  const completed = rows.filter((sale) => sale.status === "completed");
  const total = completed.reduce((sum, sale) => sum + sale.totalCents, 0);
  const pending = completed.reduce((sum, sale) => sum + saleBalanceCents(sale), 0);

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Ventas</h1>
          <p className="text-sm text-muted-foreground">{access.locationName}</p>
        </div>
        <Button asChild>
          <Link href={`/${slug}/ventas/nueva`}>
            <Plus />
            Venta normal
          </Link>
        </Button>
      </div>
      <SellModeHint mode="sale" />

      <div className="flex flex-col gap-2 sm:flex-row">
        <Select value={range} onValueChange={setRange}>
          <SelectTrigger className="w-full sm:w-40" aria-label="Periodo">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {RANGES.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <FilterSelect
          label="Vendedor"
          allLabel="Vendedor: todos"
          className="sm:w-48"
          value={seller}
          onChange={setSeller}
          options={sellers.map(([uid, name]) => ({ value: uid, label: name }))}
        />
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Folio, cliente o referencia"
          label="Buscar ventas"
        />
      </div>

      <div className="grid grid-cols-3 gap-3">
        {[
          { label: "Ventas", value: String(completed.length) },
          { label: "Vendido", value: formatCents(total) },
          { label: "Por cobrar", value: formatCents(pending) },
        ].map((stat) => (
          <div key={stat.label} className="rounded-xl border border-border bg-card p-3">
            <p className="text-xs text-muted-foreground">{stat.label}</p>
            <p className="font-mono text-lg text-foreground">{stat.value}</p>
          </div>
        ))}
      </div>

      {error && <p className="text-sm text-destructive">No se pudieron cargar las ventas.</p>}
      {isLoading && <Skeleton className="h-40 w-full" />}
      {!isLoading && rows.length === 0 && (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border p-10 text-center">
          <Receipt className="size-6 text-muted-foreground" aria-hidden />
          <p className="text-sm text-muted-foreground">
            No hay ventas en este periodo. Usa el botón “Vender” para una venta rápida.
          </p>
        </div>
      )}
      {rows.length > 0 && (
        <Paginated items={rows} resetKey={`${range}|${seller}|${query}`}>
          {(page) => (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Folio</TableHead>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Vendió</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {page.map((sale) => {
                  const balance = saleBalanceCents(sale);
                  return (
                    <TableRow key={sale.id}>
                      <TableCell>
                        <Link
                          href={`/${slug}/ventas/${sale.id}`}
                          className="font-mono font-medium text-foreground hover:underline"
                        >
                          {sale.folio}
                        </Link>
                        <span className="ml-2 text-xs text-muted-foreground">
                          {SALE_ORIGIN_LABELS[sale.origin]}
                        </span>
                      </TableCell>
                      <TableCell label="Fecha" className="font-mono text-muted-foreground">
                        {when(sale.createdAt)}
                      </TableCell>
                      <TableCell label="Cliente" className="text-muted-foreground">
                        {sale.customerName ?? "Mostrador"}
                      </TableCell>
                      <TableCell label="Vendió" className="text-muted-foreground">
                        {sale.soldByName ?? "—"}
                      </TableCell>
                      <TableCell label="Estado">
                        {sale.status === "cancelled" ? (
                          <Badge variant="outline">{SALE_STATUS_LABELS.cancelled}</Badge>
                        ) : balance > 0 ? (
                          <Badge variant="secondary">Debe {formatCents(balance)}</Badge>
                        ) : (
                          <Badge variant="secondary">Pagada</Badge>
                        )}
                      </TableCell>
                      <TableCell label="Total" className="text-right font-mono">
                        {formatCents(sale.totalCents)}
                      </TableCell>
                      {/* Acciones a la vista (Ajustes 8): antes sólo se llegaba entrando al
                          detalle. Cobrar y cancelar siguen en el detalle, con su liquidación. */}
                      <TableActionsCell>
                        <Button asChild size="sm" variant="ghost">
                          <Link href={`/${slug}/ventas/${sale.id}`}>
                            <Eye />
                            {balance > 0 && sale.status === "completed" ? "Cobrar" : "Ver"}
                          </Link>
                        </Button>
                        <SaleNoteActions sale={sale} business={business} compact />
                      </TableActionsCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </Paginated>
      )}
      {sales.length >= SALES_PAGE_SIZE && (
        <p className="text-center text-xs text-muted-foreground">
          Se muestran las {SALES_PAGE_SIZE} más recientes; acorta el periodo para ver el resto.
        </p>
      )}
    </div>
  );
}
