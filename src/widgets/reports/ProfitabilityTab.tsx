"use client";

import { AlertTriangle, ChevronDown, Loader2, RefreshCw } from "lucide-react";
import { useState } from "react";
import { useProfitability } from "@/entities/profitability";
import { formatCents } from "@/shared/lib/format";
import type { OrderProfit, ProfitSummary } from "@/shared/lib/profitability";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Skeleton } from "@/shared/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { Paginated } from "@/shared/ui/pagination-bar";

const pct = (rate: number | null) => (rate === null ? "—" : `${Math.round(rate * 100)}%`);
const signed = (cents: number) => (
  <span className={cents < 0 ? "text-destructive" : "text-foreground"}>{formatCents(cents)}</span>
);
const dateFormatter = new Intl.DateTimeFormat("es-MX", { dateStyle: "medium" });

function SummaryCells({ row }: { row: ProfitSummary }) {
  return (
    <>
      <TableCell label="Pagado" className="text-right font-mono">
        {formatCents(row.paidCents)}
      </TableCell>
      <TableCell label="Recuperado" className="text-right font-mono">
        {formatCents(row.recoveredCents)}
      </TableCell>
      <TableCell label="Por recuperar" className="text-right font-mono">
        {formatCents(row.toRecoverCents)}
      </TableCell>
      <TableCell label="Queda" className="text-right font-mono">
        {row.remainingQty}
        {row.projectedCents > 0 && (
          <span className="block text-xs text-muted-foreground">
            {formatCents(row.projectedCents)}
            {row.unpricedQty > 0 && ` · ${row.unpricedQty} sin precio`}
          </span>
        )}
      </TableCell>
      <TableCell label="Resultado" className="text-right font-mono">
        {signed(row.resultCents)}
        {row.open && (
          <span className="block text-xs text-muted-foreground">
            proyectado {formatCents(row.projectedResultCents)}
          </span>
        )}
      </TableCell>
      <TableCell label="% merma" className="text-right font-mono">
        {pct(row.scrapRate)}
      </TableCell>
    </>
  );
}

function OrderRow({ order, supplier }: { order: OrderProfit; supplier: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <TableRow>
        <TableCell>
          <div className="flex flex-col">
            <span className="flex items-center gap-2 font-mono text-foreground">
              {order.folio}
              <Badge variant={order.open ? "secondary" : "outline"}>
                {order.open ? "Abierta" : "Cerrada"}
              </Badge>
            </span>
            <span className="text-xs text-muted-foreground">
              {supplier} · {dateFormatter.format(order.purchasedAt)}
              {order.repairsCents > 0 && ` · reparaciones ${formatCents(order.repairsCents)}`}
            </span>
            {order.bundles.length > 0 && (
              <button
                type="button"
                className="inline-flex w-fit items-center gap-1 text-xs text-primary-text underline-offset-4 hover:underline"
                onClick={() => setOpen((current) => !current)}
                aria-expanded={open}
              >
                <ChevronDown
                  className={`size-3.5 transition-transform ${open ? "rotate-180" : ""}`}
                  aria-hidden
                />
                {order.bundles.length === 1 ? "1 lote surtido" : `${order.bundles.length} lotes`}
              </button>
            )}
          </div>
        </TableCell>
        <SummaryCells row={order} />
      </TableRow>
      {open &&
        order.bundles.map((bundle) => (
          <TableRow key={bundle.lineId} className="bg-muted">
            <TableCell className="pl-6 text-sm text-foreground">{bundle.label}</TableCell>
            <SummaryCells row={bundle} />
          </TableRow>
        ))}
    </>
  );
}

/**
 * Rentabilidad (Fase 10): "¿de verdad estoy ganando o tengo que subir precios?". Por compra (con
 * sus lotes), por producto y por proveedor. Abierta mientras quede stock, con proyección a precio
 * directo de lo que queda. No cambia ningún precio.
 */
export function ProfitabilityTab({ workspaceId }: { workspaceId: string }) {
  const { data, isLoading, isFetching, error, refetch } = useProfitability(workspaceId);

  if (isLoading) return <Skeleton className="h-60 w-full" />;
  if (error || !data) {
    return <p className="text-sm text-destructive">No se pudo calcular la rentabilidad.</p>;
  }
  const supplierName = (supplierId: string | null) =>
    data.suppliers.find((row) => row.supplierId === supplierId)?.name ?? "Sin proveedor";
  const warnings = data.products.filter((row) => row.suggestion);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          De todo el historial (no usa el periodo). Recuperado = lo que pagaron los puntos y las
          ventas directas, incluida la merma vendida.
        </p>
        <Button size="sm" variant="outline" onClick={() => void refetch()} disabled={isFetching}>
          {isFetching ? <Loader2 className="animate-spin" /> : <RefreshCw />}
          Actualizar
        </Button>
      </div>
      {data.unattributedQty > 0 && (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <AlertTriangle className="size-4" aria-hidden />
          <span className="font-mono">{data.unattributedQty}</span> piezas vendidas no se pudieron
          ligar a una compra (stock sin capa de costo).
        </p>
      )}

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-foreground">Por compra</h2>
        {data.orders.length === 0 ? (
          <p className="text-sm text-muted-foreground">Todavía no hay compras recibidas.</p>
        ) : (
          <Paginated items={data.orders}>
            {(page) => (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Compra</TableHead>
                    <TableHead className="text-right">Pagado</TableHead>
                    <TableHead className="text-right">Recuperado</TableHead>
                    <TableHead className="text-right">Por recuperar</TableHead>
                    <TableHead className="text-right">Queda</TableHead>
                    <TableHead className="text-right">Resultado</TableHead>
                    <TableHead className="text-right">% merma</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {page.map((order) => (
                    <OrderRow
                      key={order.orderId}
                      order={order}
                      supplier={supplierName(order.supplierId)}
                    />
                  ))}
                </TableBody>
              </Table>
            )}
          </Paginated>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-foreground">Por producto</h2>
        {warnings.length > 0 && (
          <p className="text-xs text-muted-foreground">
            <span className="font-mono">{warnings.length}</span> productos con sugerencia de precio.
            Sólo es aviso: ningún precio cambia solo.
          </p>
        )}
        {data.products.length === 0 ? (
          <p className="text-sm text-muted-foreground">Todavía no hay ventas.</p>
        ) : (
          <Paginated items={data.products}>
            {(page) => (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Producto</TableHead>
                    <TableHead className="text-right">Vendidas</TableHead>
                    <TableHead className="text-right">Venta prom.</TableHead>
                    <TableHead className="text-right">Costo prom.</TableHead>
                    <TableHead className="text-right">Margen</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {page.map((row) => (
                    <TableRow key={row.productId}>
                      <TableCell>
                        <div className="flex flex-col">
                          <span className="text-foreground">{row.name}</span>
                          {row.suggestion && (
                            <span className="flex items-center gap-1 text-xs text-destructive">
                              <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
                              {row.suggestion}
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell label="Vendidas" className="text-right font-mono">
                        {row.soldQty}
                      </TableCell>
                      <TableCell label="Venta prom." className="text-right font-mono">
                        {row.avgSaleCents === null ? "—" : formatCents(row.avgSaleCents)}
                      </TableCell>
                      <TableCell label="Costo prom." className="text-right font-mono">
                        {row.avgCostCents === null ? "—" : formatCents(row.avgCostCents)}
                      </TableCell>
                      <TableCell label="Margen" className="text-right font-mono">
                        {row.soldQty > 0 ? signed(row.marginCents) : "—"}
                        <span className="block text-xs text-muted-foreground">
                          {pct(row.marginRate)}
                        </span>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Paginated>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-foreground">Proveedores</h2>
        <p className="text-xs text-muted-foreground">
          Del que más deja al que menos, por resultado proyectado sobre lo invertido.
        </p>
        {data.suppliers.length === 0 ? (
          <p className="text-sm text-muted-foreground">Sin compras todavía.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Proveedor</TableHead>
                <TableHead className="text-right">Compras</TableHead>
                <TableHead className="text-right">Pagado</TableHead>
                <TableHead className="text-right">Proyectado</TableHead>
                <TableHead className="text-right">Rendimiento</TableHead>
                <TableHead className="text-right">% merma</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.suppliers.map((row) => (
                <TableRow key={row.supplierId ?? "none"}>
                  <TableCell className="text-foreground">{row.name}</TableCell>
                  <TableCell label="Compras" className="text-right font-mono">
                    {row.orders}
                  </TableCell>
                  <TableCell label="Pagado" className="text-right font-mono">
                    {formatCents(row.paidCents)}
                  </TableCell>
                  <TableCell label="Proyectado" className="text-right font-mono">
                    {signed(row.projectedResultCents)}
                  </TableCell>
                  <TableCell label="Rendimiento" className="text-right font-mono">
                    {pct(row.returnRate)}
                  </TableCell>
                  <TableCell label="% merma" className="text-right font-mono">
                    {pct(row.scrapRate)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>
    </div>
  );
}
