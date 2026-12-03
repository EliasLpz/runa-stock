"use client";

import { Download } from "lucide-react";
import { useState } from "react";
import { useBranches } from "@/entities/branch";
import { MAIN_LOCATION_ID } from "@/entities/location";
import { useSettlements } from "@/entities/payment";
import { usePdfSettings } from "@/entities/pdf-settings";
import { useQuotations } from "@/entities/quotation";
import { useReportSales } from "@/entities/sale";
import { exportToCsv } from "@/shared/lib/exportToCsv";
import { formatCents } from "@/shared/lib/format";
import { generateSlug } from "@/shared/lib/slugify";
import { Button } from "@/shared/ui/button";
import { FILTER_ALL, FilterSelect } from "@/shared/ui/filter-select";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { Skeleton } from "@/shared/ui/skeleton";
import {
  ACCOUNTANT_PAYMENT_COLUMNS,
  ACCOUNTANT_SALE_COLUMNS,
  accountantPaymentRows,
  accountantSalesRows,
  accountantTotals,
  recentMonths,
} from "./model/accountant";

const DAY_MS = 24 * 60 * 60 * 1000;
/** Abonos del mes a ventas de hasta seis meses antes (más atrás no se leen). */
const PAYMENTS_LOOKBACK_MS = 183 * DAY_MS;
/** Mercado Pago libera días después de cobrar: se buscan depósitos hasta dos meses después. */
const DEPOSIT_WINDOW_MS = 62 * DAY_MS;

/**
 * "Para tu contador" (Fase 24, D-24.8 a D-24.10): elige el mes (y, en la principal, la ubicación)
 * y baja dos CSV armados en el navegador con lo que Reportes ya lee. Las columnas del cuadre de
 * Mercado Pago sólo se llenan para quien es admin de esa ubicación (lo dicen las reglas).
 */
export function AccountantTab({
  workspaceId,
  now,
  /** Ubicación activa (la principal o el punto del admin). */
  locationId,
  locationName,
  /** Admin de la principal: ve todas las ventas y elige la ubicación. */
  seesAll,
  /** Admin de la ubicación activa: lee el cuadre de Mercado Pago. */
  isLocationAdmin,
}: {
  workspaceId: string | null;
  now: number;
  locationId: string;
  locationName: string;
  seesAll: boolean;
  isLocationAdmin: boolean;
}) {
  const months = recentMonths(now);
  const [monthKey, setMonthKey] = useState(months[0]?.key ?? "");
  const [location, setLocation] = useState(seesAll ? FILTER_ALL : locationId);
  const month = months.find((item) => item.key === monthKey) ?? months[0]!;

  const { sales: rawSales, isLoading } = useReportSales(
    workspaceId,
    seesAll ? null : locationId,
    month.from - PAYMENTS_LOOKBACK_MS,
  );
  const { quotations } = useQuotations(workspaceId, locationId);
  const { settlements } = useSettlements(workspaceId, isLocationAdmin ? locationId : null, {
    beginDate: month.from,
    endDate: month.to + DEPOSIT_WINDOW_MS,
  });
  const { settings } = usePdfSettings(workspaceId);
  const { branches } = useBranches(seesAll ? workspaceId : null);

  const picked = (id: string) => location === FILTER_ALL || id === location;
  const sales = rawSales.filter((sale) => picked(sale.locationId));
  const ownQuotations = quotations.filter((quotation) => picked(quotation.locationId));
  const saleRows = accountantSalesRows(sales, month, settings.taxPct);
  const paymentRows = accountantPaymentRows(sales, ownQuotations, month, settlements);
  const totals = accountantTotals(sales, paymentRows, month);
  const pickedName =
    location === FILTER_ALL
      ? "todas"
      : location === MAIN_LOCATION_ID
        ? "principal"
        : (branches.find((branch) => branch.id === location)?.name ?? locationName);
  const fileName = (kind: string) => `${kind}-${month.key}-${generateSlug(pickedName)}`;
  const showsDeposits = isLocationAdmin && (location === FILTER_ALL || location === locationId);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-xs text-muted-foreground">
        Dos archivos del mes para mandarle a tu contador. Se abren en Excel o Google Sheets.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Select value={month.key} onValueChange={setMonthKey}>
          <SelectTrigger className="w-full sm:w-48" aria-label="Mes">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {months.map((item) => (
              <SelectItem key={item.key} value={item.key}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {seesAll && (
          <FilterSelect
            label="Ubicación"
            allLabel="Todas las ubicaciones"
            value={location}
            onChange={setLocation}
            options={[
              { value: MAIN_LOCATION_ID, label: "Bodega principal" },
              ...branches
                .filter((branch) => !branch.archivedAt)
                .map((branch) => ({ value: branch.id, label: branch.name })),
            ]}
          />
        )}
      </div>

      {isLoading ? (
        <Skeleton className="h-28 w-full" />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-2 rounded-lg border border-border p-3">
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-medium text-foreground">Ventas</span>
              <span className="text-xs text-muted-foreground">
                Una fila por venta, también las canceladas: subtotal sin IVA, IVA, descuento, envío,
                total, lo cobrado por método y saldo.
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              <span className="font-mono text-foreground">{totals.sales}</span> ventas
              {totals.cancelled > 0 && (
                <>
                  {" "}
                  (<span className="font-mono">{totals.cancelled}</span> canceladas)
                </>
              )}{" "}
              · vendido{" "}
              <span className="font-mono text-foreground">{formatCents(totals.soldCents)}</span>
            </p>
            <Button
              size="sm"
              variant="outline"
              className="w-fit"
              disabled={saleRows.length === 0}
              onClick={() => exportToCsv(fileName("ventas"), saleRows, ACCOUNTANT_SALE_COLUMNS)}
            >
              <Download />
              Bajar ventas
            </Button>
          </div>
          <div className="flex flex-col gap-2 rounded-lg border border-border p-3">
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-medium text-foreground">Pagos por fecha de cobro</span>
              <span className="text-xs text-muted-foreground">
                Una fila por abono cobrado en el mes (los reembolsos en negativo), con método,
                referencia y quién lo registró.
                {showsDeposits &&
                  " Los de Mercado Pago que ya están en tu cuadre llevan comisión, neto y fecha de depósito."}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              <span className="font-mono text-foreground">{totals.payments}</span> pagos · cobrado{" "}
              <span className="font-mono text-foreground">
                {formatCents(totals.collectedCents)}
              </span>
            </p>
            <Button
              size="sm"
              variant="outline"
              className="w-fit"
              disabled={paymentRows.length === 0}
              onClick={() =>
                exportToCsv(fileName("pagos"), paymentRows, ACCOUNTANT_PAYMENT_COLUMNS)
              }
            >
              <Download />
              Bajar pagos
            </Button>
          </div>
        </div>
      )}

      <ul className="flex list-disc flex-col gap-1 pl-4 text-xs text-muted-foreground">
        <li>
          {settings.taxPct > 0 ? (
            <>
              El IVA se desglosa del total con la tasa de Ajustes → Documentos PDF (
              <span className="font-mono">{settings.taxPct}%</span>, precios con IVA incluido).
            </>
          ) : (
            "En Ajustes → Documentos PDF la tasa de IVA es 0: la columna de IVA sale en cero."
          )}
        </li>
        <li>Los pagos incluyen abonos a ventas de hasta seis meses antes.</li>
        {!showsDeposits && (
          <li>
            La comisión y el depósito de Mercado Pago sólo los ve el admin de cada ubicación (en
            Ajustes → Cobro): aquí esas columnas salen vacías.
          </li>
        )}
        <li>No es contabilidad electrónica del SAT: tu contador la arma con estos archivos.</li>
      </ul>
    </div>
  );
}
