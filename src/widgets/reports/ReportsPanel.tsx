"use client";

import { AlertTriangle, Download } from "lucide-react";
import { useState } from "react";
import { useBranches } from "@/entities/branch";
import {
  CONDITION_LABELS,
  CONDITIONS,
  isTransitLocation,
  repairSupplierId,
  useMovementCostsSince,
  useMovementsSince,
  useRepairs,
  useStock,
  WRITTEN_OFF_LOCATION_ID,
} from "@/entities/inventory";
import { MAIN_LOCATION_ID } from "@/entities/location";
import { useProducts } from "@/entities/product";
import { useReportSales, useSaleCosts } from "@/entities/sale";
import { useCurrentWorkspaceId } from "@/entities/session";
import { useSuppliers } from "@/entities/supplier";
import { useLedgerAccess } from "@/entities/team";
import { useNow } from "@/shared/hooks/useNow";
import { exportToCsv, type CsvColumn } from "@/shared/lib/exportToCsv";
import { formatCents } from "@/shared/lib/format";
import { inRange, monthBuckets, periodLabel, periodRange, type Period } from "@/shared/lib/periods";
import { Button } from "@/shared/ui/button";
import { PeriodSelect } from "@/shared/ui/period-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import { AccountantTab } from "./AccountantTab";
import { ProfitabilityTab } from "./ProfitabilityTab";
import {
  branchProfit,
  inventoryByLocation,
  monthlyBreakdown,
  salesBySeller,
  shrinkBySupplier,
  warehouseProfit,
} from "./model/reports";

const pesos = (cents: number) => (cents / 100).toFixed(2);

function CsvButton<T extends Record<string, unknown>>({
  name,
  rows,
  columns,
}: {
  name: string;
  rows: T[];
  columns: CsvColumn<T>[];
}) {
  return (
    <Button
      variant="outline"
      size="sm"
      className="w-fit"
      disabled={rows.length === 0}
      onClick={() => exportToCsv(name, rows, columns)}
    >
      <Download />
      CSV
    </Button>
  );
}

function Empty() {
  return <p className="p-6 text-center text-sm text-muted-foreground">Sin datos en el periodo.</p>;
}

/**
 * Reportes del §5 (D-9.4, al vuelo por periodo). El admin de la principal ve todo con costos;
 * ventas de la principal, ventas e inventario; el admin de un punto, lo suyo.
 */
export function ReportsPanel() {
  const workspaceId = useCurrentWorkspaceId();
  const access = useLedgerAccess();
  const now = useNow();
  const [period, setPeriod] = useState<Period>("month");
  const [tab, setTab] = useState<string | null>(null);
  const range = periodRange(period, now);
  const ready = now > 0;
  const admin = access.seesCosts;
  const mainReader = access.canViewAll;
  const own = access.ownBranchId;

  const salesScope = admin ? null : mainReader ? MAIN_LOCATION_ID : own;
  const { sales: rawSales } = useReportSales(
    ready && (admin || salesScope) ? workspaceId : null,
    salesScope,
    range.from,
  );
  const costs = useSaleCosts(ready && admin ? workspaceId : null, range.from);
  const { repairs } = useRepairs(admin ? workspaceId : null, true);
  const { stock } = useStock(mainReader ? workspaceId : null, null);
  const { movements: rawMovements } = useMovementsSince(
    ready && admin ? workspaceId : null,
    range.from,
  );
  const movementCosts = useMovementCostsSince(ready && admin ? workspaceId : null, range.from);
  const { products } = useProducts(admin ? workspaceId : null);
  const { suppliers } = useSuppliers(mainReader ? workspaceId : null);
  const { branches } = useBranches(mainReader ? workspaceId : null);

  if (!mainReader && !own) {
    return (
      <p className="mx-auto max-w-md text-center text-sm text-muted-foreground">
        Los reportes los ven admin y ventas de la principal y el admin de cada punto.
      </p>
    );
  }

  const sales = rawSales.filter((sale) => inRange(sale.createdAt, range));
  const movements = rawMovements.filter((movement) => inRange(movement.at, range));
  const supplierName = (id: string | null) =>
    suppliers.find((supplier) => supplier.id === id)?.name ?? "Sin proveedor";
  const locationLabel = (id: string) => {
    if (id === MAIN_LOCATION_ID) return "Bodega principal";
    if (id === WRITTEN_OFF_LOCATION_ID) return "Dada de baja";
    if (isTransitLocation(id)) return "En camino a un punto";
    const supplierId = repairSupplierId(id);
    if (supplierId) return `Técnico · ${supplierName(supplierId)}`;
    return branches.find((branch) => branch.id === id)?.name ?? "Punto";
  };

  const branchRows = branchProfit(sales);
  // Fase 18.4: la columna de envíos sólo sale cuando algún punto cobró envíos.
  const hasShipping = branchRows.some((row) => row.shippingCents > 0);
  const warehouse = admin ? warehouseProfit(sales, costs, repairs, range) : null;
  const sellerRows = salesBySeller(sales);
  const inventoryRows = inventoryByLocation(stock);
  const supplierOf = (productId: string) =>
    products.find((product) => product.id === productId)?.supplierId ?? null;
  const shrinkRows = admin ? shrinkBySupplier(movements, movementCosts, supplierOf) : [];

  // Mes a mes: "Todo" arranca en la primera venta, no en 1970.
  const firstSale = sales.reduce((min, sale) => Math.min(min, sale.createdAt), range.to);
  const months = monthBuckets({
    from: period === "all" ? Math.max(range.from, firstSale) : range.from,
    to: range.to,
  });
  const monthRows = monthlyBreakdown(sales, costs, repairs, months, admin);
  const topMonthCents = Math.max(1, ...monthRows.map((row) => row.revenueCents));

  // La rentabilidad lee toda la bodega con costos: sólo el admin de la principal (la ruta lo exige).
  const profitability = admin;
  const tabs = [
    months.length > 0 && { value: "months", label: "Mes a mes" },
    admin && { value: "warehouse", label: "Ganancia de la bodega" },
    (admin || own) && { value: "branches", label: own ? "Mi ganancia" : "Ganancia de puntos" },
    { value: "sellers", label: "Ventas por vendedor" },
    mainReader && { value: "inventory", label: "Inventario" },
    admin && { value: "shrink", label: "Merma" },
    profitability && { value: "profitability", label: "Rentabilidad" },
    { value: "accountant", label: "Para tu contador" },
  ].filter((item): item is { value: string; label: string } => Boolean(item));
  // Controladas: "Mes a mes" aparece y desaparece con el periodo. Si la elegida ya no está, la
  // primera (que con un año o un rango es justo "Mes a mes").
  const activeTab = tabs.some((item) => item.value === tab) ? tab! : tabs[0]?.value;

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Reportes</h1>
          <p className="text-sm text-muted-foreground">{access.locationName}</p>
        </div>
        <PeriodSelect value={period} onChange={setPeriod} />
      </div>

      <Tabs value={activeTab} onValueChange={setTab}>
        <TabsList className="flex-wrap">
          {tabs.map((item) => (
            <TabsTrigger key={item.value} value={item.value}>
              {item.label}
            </TabsTrigger>
          ))}
        </TabsList>

        {months.length > 0 && (
          <TabsContent value="months" className="flex flex-col gap-3">
            <p className="text-xs text-muted-foreground">
              {periodLabel(period)}, mes por mes.{" "}
              {admin
                ? "Ingreso y ganancia de la bodega, como en su pestaña."
                : "Ventas cerradas y lo que se cobró."}
            </p>
            <CsvButton
              name="mes-a-mes"
              rows={monthRows.map((row) => ({
                mes: row.label,
                ventas: row.sales,
                ingresos: pesos(row.revenueCents),
                ...(admin
                  ? {
                      costo: pesos(row.costCents),
                      reparaciones: pesos(row.repairsCents),
                      ganancia: pesos(row.profitCents),
                    }
                  : {}),
              }))}
              columns={[
                { key: "mes", label: "Mes" },
                { key: "ventas", label: "Ventas" },
                { key: "ingresos", label: admin ? "Ingresos" : "Cobrado" },
                ...(admin
                  ? [
                      { key: "costo" as const, label: "Costo" },
                      { key: "reparaciones" as const, label: "Reparaciones" },
                      { key: "ganancia" as const, label: "Ganancia" },
                    ]
                  : []),
              ]}
            />
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Mes</TableHead>
                  <TableHead className="text-right">Ventas</TableHead>
                  <TableHead className="text-right">{admin ? "Ingresos" : "Cobrado"}</TableHead>
                  {admin && <TableHead className="text-right">Costo</TableHead>}
                  {admin && <TableHead className="text-right">Reparaciones</TableHead>}
                  {admin && <TableHead className="text-right">Ganancia</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {monthRows.map((row) => (
                  <TableRow key={row.key}>
                    <TableCell className="text-foreground capitalize">
                      <span className="flex flex-col gap-1">
                        {row.label}
                        <span className="h-1 w-full max-w-40 overflow-hidden rounded-full bg-muted">
                          <span
                            className="block h-full rounded-full bg-primary"
                            style={{ width: `${(row.revenueCents / topMonthCents) * 100}%` }}
                          />
                        </span>
                      </span>
                    </TableCell>
                    <TableCell label="Ventas" className="text-right font-mono">
                      {row.sales}
                    </TableCell>
                    <TableCell
                      label={admin ? "Ingresos" : "Cobrado"}
                      className="text-right font-mono text-foreground"
                    >
                      {formatCents(row.revenueCents)}
                    </TableCell>
                    {admin && (
                      <TableCell label="Costo" className="text-right font-mono">
                        {formatCents(row.costCents)}
                      </TableCell>
                    )}
                    {admin && (
                      <TableCell label="Reparaciones" className="text-right font-mono">
                        {formatCents(row.repairsCents)}
                      </TableCell>
                    )}
                    {admin && (
                      <TableCell
                        label="Ganancia"
                        className={`text-right font-mono ${row.profitCents < 0 ? "text-destructive" : "text-foreground"}`}
                      >
                        {formatCents(row.profitCents)}
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TabsContent>
        )}

        {warehouse && (
          <TabsContent value="warehouse" className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ["Ingresos", warehouse.revenueCents],
                ["Costo de lo vendido", warehouse.costCents],
                ["Reparaciones", warehouse.repairsCents],
                ["Ganancia", warehouse.profitCents],
              ].map(([label, cents]) => (
                <div key={label} className="rounded-xl border border-border bg-card p-3">
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className="font-mono text-lg text-foreground">{formatCents(Number(cents))}</p>
                </div>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              En un punto, el ingreso de la bodega es el precio a punto de lo que el punto vendió.
            </p>
            {warehouse.shippingCents > 0 && (
              <p className="text-xs text-muted-foreground">
                Ingreso por envíos de la principal:{" "}
                <span className="font-mono text-foreground">
                  {formatCents(warehouse.shippingCents)}
                </span>
                . Va aparte: no entra en los ingresos ni en la ganancia.
              </p>
            )}
            {warehouse.pendingCost && (
              <p className="flex items-center gap-1 text-xs text-destructive">
                <AlertTriangle className="size-3.5" aria-hidden />
                Hay ventas de lotes sin prorratear: su costo es provisional.
              </p>
            )}
            <CsvButton
              name="ganancia-bodega"
              rows={warehouse.rows.map((row) => ({
                ubicacion: row.locationName,
                ventas: row.sales,
                ingresos: pesos(row.revenueCents),
                costo: pesos(row.costCents),
                ganancia: pesos(row.profitCents),
              }))}
              columns={[
                { key: "ubicacion", label: "Ubicación" },
                { key: "ventas", label: "Ventas" },
                { key: "ingresos", label: "Ingresos" },
                { key: "costo", label: "Costo" },
                { key: "ganancia", label: "Ganancia" },
              ]}
            />
            {warehouse.rows.length === 0 ? (
              <Empty />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Ubicación</TableHead>
                    <TableHead className="text-right">Ventas</TableHead>
                    <TableHead className="text-right">Ingresos</TableHead>
                    <TableHead className="text-right">Costo</TableHead>
                    <TableHead className="text-right">Ganancia</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {warehouse.rows.map((row) => (
                    <TableRow key={row.locationId}>
                      <TableCell className="text-foreground">{row.locationName}</TableCell>
                      <TableCell label="Ventas" className="text-right font-mono">
                        {row.sales}
                      </TableCell>
                      <TableCell label="Ingresos" className="text-right font-mono">
                        {formatCents(row.revenueCents)}
                      </TableCell>
                      <TableCell label="Costo" className="text-right font-mono">
                        {formatCents(row.costCents)}
                      </TableCell>
                      <TableCell label="Ganancia" className="text-right font-mono text-foreground">
                        {formatCents(row.profitCents)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </TabsContent>
        )}

        <TabsContent value="branches" className="flex flex-col gap-3">
          <p className="text-xs text-muted-foreground">
            Σ (precio final − precio a punto) de lo que se vendió en cada punto.
            {hasShipping && " Los envíos van aparte (no son producto)."}
          </p>
          <CsvButton
            name="ganancia-puntos"
            rows={branchRows.map((row) => ({
              punto: row.locationName,
              ventas: row.sales,
              vendido: pesos(row.revenueCents),
              precioAPunto: pesos(row.branchCostCents),
              ganancia: pesos(row.profitCents),
              envios: pesos(row.shippingCents),
            }))}
            columns={[
              { key: "punto", label: "Punto" },
              { key: "ventas", label: "Ventas" },
              { key: "vendido", label: "Vendido" },
              { key: "precioAPunto", label: "Precio a punto" },
              { key: "ganancia", label: "Ganancia del punto" },
              ...(hasShipping ? [{ key: "envios" as const, label: "Ingreso por envíos" }] : []),
            ]}
          />
          {branchRows.length === 0 ? (
            <Empty />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Punto</TableHead>
                  <TableHead className="text-right">Ventas</TableHead>
                  <TableHead className="text-right">Vendido</TableHead>
                  <TableHead className="text-right">Precio a punto</TableHead>
                  <TableHead className="text-right">Ganancia</TableHead>
                  {hasShipping && <TableHead className="text-right">Envíos</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {branchRows.map((row) => (
                  <TableRow key={row.locationId}>
                    <TableCell className="text-foreground">{row.locationName}</TableCell>
                    <TableCell label="Ventas" className="text-right font-mono">
                      {row.sales}
                    </TableCell>
                    <TableCell label="Vendido" className="text-right font-mono">
                      {formatCents(row.revenueCents)}
                    </TableCell>
                    <TableCell label="Precio a punto" className="text-right font-mono">
                      {formatCents(row.branchCostCents)}
                    </TableCell>
                    <TableCell label="Ganancia" className="text-right font-mono text-foreground">
                      {formatCents(row.profitCents)}
                    </TableCell>
                    {hasShipping && (
                      <TableCell label="Envíos" className="text-right font-mono">
                        {formatCents(row.shippingCents)}
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </TabsContent>

        <TabsContent value="sellers" className="flex flex-col gap-3">
          <CsvButton
            name="ventas-por-vendedor"
            rows={sellerRows.map((row) => ({
              ubicacion: row.locationName,
              vendedor: row.sellerName,
              ventas: row.sales,
              piezas: row.pieces,
              total: pesos(row.totalCents),
              promedio: pesos(row.averageCents),
            }))}
            columns={[
              { key: "ubicacion", label: "Ubicación" },
              { key: "vendedor", label: "Vendedor" },
              { key: "ventas", label: "Ventas" },
              { key: "piezas", label: "Piezas" },
              { key: "total", label: "Total" },
              { key: "promedio", label: "Ticket promedio" },
            ]}
          />
          {sellerRows.length === 0 ? (
            <Empty />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Vendedor</TableHead>
                  <TableHead>Ubicación</TableHead>
                  <TableHead className="text-right">Ventas</TableHead>
                  <TableHead className="text-right">Piezas</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-right">Promedio</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sellerRows.map((row) => (
                  <TableRow key={`${row.locationId}|${row.sellerId}`}>
                    <TableCell className="text-foreground">{row.sellerName}</TableCell>
                    <TableCell label="Ubicación" className="text-muted-foreground">
                      {row.locationName}
                    </TableCell>
                    <TableCell label="Ventas" className="text-right font-mono">
                      {row.sales}
                    </TableCell>
                    <TableCell label="Piezas" className="text-right font-mono">
                      {row.pieces}
                    </TableCell>
                    <TableCell label="Total" className="text-right font-mono text-foreground">
                      {formatCents(row.totalCents)}
                    </TableCell>
                    <TableCell label="Promedio" className="text-right font-mono">
                      {formatCents(row.averageCents)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </TabsContent>

        {mainReader && (
          <TabsContent value="inventory" className="flex flex-col gap-3">
            <p className="text-xs text-muted-foreground">
              Piezas al día de hoy (no depende del periodo).
            </p>
            <CsvButton
              name="inventario-por-ubicacion"
              rows={inventoryRows.map((row): Record<string, string | number> => ({
                ubicacion: locationLabel(row.locationId),
                ...Object.fromEntries(CONDITIONS.map((c) => [c, row.byCondition[c]])),
                total: row.total,
              }))}
              columns={[
                { key: "ubicacion", label: "Ubicación" },
                ...CONDITIONS.map((c) => ({ key: c, label: CONDITION_LABELS[c] })),
                { key: "total", label: "Total" },
              ]}
            />
            {inventoryRows.length === 0 ? (
              <Empty />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Ubicación</TableHead>
                    {CONDITIONS.map((c) => (
                      <TableHead key={c} className="text-right">
                        {CONDITION_LABELS[c]}
                      </TableHead>
                    ))}
                    <TableHead className="text-right">Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {inventoryRows.map((row) => (
                    <TableRow key={row.locationId}>
                      <TableCell className="text-foreground">
                        {locationLabel(row.locationId)}
                      </TableCell>
                      {CONDITIONS.map((c) => (
                        <TableCell
                          key={c}
                          label={CONDITION_LABELS[c]}
                          className="text-right font-mono"
                        >
                          {row.byCondition[c] || "—"}
                        </TableCell>
                      ))}
                      <TableCell label="Total" className="text-right font-mono text-foreground">
                        {row.total}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </TabsContent>
        )}

        {admin && (
          <TabsContent value="shrink" className="flex flex-col gap-3">
            <p className="text-xs text-muted-foreground">
              Por proveedor del producto: lo que llegó como merma o para piezas más lo que se dio de
              baja, sobre lo recibido en el periodo.
            </p>
            <CsvButton
              name="merma-por-proveedor"
              rows={shrinkRows.map((row) => ({
                proveedor: supplierName(row.supplierId),
                recibido: row.receivedQty,
                llegoMerma: row.scrapReceivedQty,
                bajas: row.writtenOffQty,
                costoBajas: pesos(row.writeOffCostCents),
                merma: row.shrinkPct ?? "",
              }))}
              columns={[
                { key: "proveedor", label: "Proveedor" },
                { key: "recibido", label: "Recibido" },
                { key: "llegoMerma", label: "Llegó como merma" },
                { key: "bajas", label: "Bajas" },
                { key: "costoBajas", label: "Costo de bajas" },
                { key: "merma", label: "% merma" },
              ]}
            />
            {shrinkRows.length === 0 ? (
              <Empty />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Proveedor</TableHead>
                    <TableHead className="text-right">Recibido</TableHead>
                    <TableHead className="text-right">Llegó merma</TableHead>
                    <TableHead className="text-right">Bajas</TableHead>
                    <TableHead className="text-right">Costo bajas</TableHead>
                    <TableHead className="text-right">% merma</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shrinkRows.map((row) => (
                    <TableRow key={row.supplierId ?? "none"}>
                      <TableCell className="text-foreground">
                        {supplierName(row.supplierId)}
                      </TableCell>
                      <TableCell label="Recibido" className="text-right font-mono">
                        {row.receivedQty}
                      </TableCell>
                      <TableCell label="Llegó merma" className="text-right font-mono">
                        {row.scrapReceivedQty}
                      </TableCell>
                      <TableCell label="Bajas" className="text-right font-mono">
                        {row.writtenOffQty}
                      </TableCell>
                      <TableCell label="Costo bajas" className="text-right font-mono">
                        {formatCents(row.writeOffCostCents)}
                      </TableCell>
                      <TableCell label="% merma" className="text-right font-mono text-foreground">
                        {row.shrinkPct === null ? "—" : `${row.shrinkPct}%`}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </TabsContent>
        )}
        {profitability && (
          <TabsContent value="profitability" className="flex flex-col gap-3">
            <ProfitabilityTab workspaceId={workspaceId} />
          </TabsContent>
        )}

        <TabsContent value="accountant" className="flex flex-col gap-3">
          {ready && access.locationId && (
            <AccountantTab
              workspaceId={workspaceId}
              now={now}
              locationId={access.locationId}
              locationName={access.locationName}
              seesAll={admin}
              isLocationAdmin={admin || own !== null}
            />
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
