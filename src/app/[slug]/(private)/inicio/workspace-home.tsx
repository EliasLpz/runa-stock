"use client";

import {
  ArrowRight,
  ClipboardList,
  FileText,
  Inbox,
  PackageMinus,
  Receipt,
  Ticket as TicketIcon,
  TrendingUp,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useBranches } from "@/entities/branch";
import { isPending, MAX_REQUEST_LINES, useBranchRequests } from "@/entities/branch-request";
import {
  isStockLocation,
  lowStockMinimum,
  receiveDefaultFrom,
  restockQty,
  useRepairs,
  useStock,
  useStockAlertSettings,
} from "@/entities/inventory";
import { useBalance, useBalances } from "@/entities/ledger";
import { MAIN_LOCATION_ID, useActiveLocation } from "@/entities/location";
import { useModuleAccess } from "@/entities/module-access";
import { useProducts } from "@/entities/product";
import { usePurchaseOrders } from "@/entities/purchase-order";
import { useQuotations } from "@/entities/quotation";
import { useReportSales, useSaleCosts, useSales } from "@/entities/sale";
import {
  useCurrentUserId,
  useCurrentWorkspaceId,
  useCurrentWorkspaceSlug,
  useSessionStore,
} from "@/entities/session";
import { useLedgerAccess, usePurchaseAccess, useSaleAccess, type AppModule } from "@/entities/team";
import { TERMINAL_TICKET_STATUSES, useTickets } from "@/entities/ticket";
import { useWorkspace } from "@/entities/workspace";
import { NewRequestDialog } from "@/features/branch-requests";
import { LowStockAlertPrefs } from "@/features/inventory";
import { useNow } from "@/shared/hooks/useNow";
import { formatCents } from "@/shared/lib/format";
import { periodRange } from "@/shared/lib/periods";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Skeleton } from "@/shared/ui/skeleton";
import { HomeQuickActions } from "@/widgets/app-layout";
import { warehouseProfit } from "@/widgets/reports";
import {
  LOW_STOCK_UNITS,
  lowStock,
  ordersToReceive,
  pendingQuotations,
  pendingUnits,
  summarizeSales,
} from "./_model/dashboard";

const LIST_LIMIT = 5;

/**
 * Inicio como tablero (patrón del Dashboard de Runa Forge): lo que se vendió, lo que se ganó, lo
 * que se está acabando y lo que espera a alguien. Cada tarjeta sale sólo si el rol la puede ver en
 * la ubicación activa (los mismos módulos y banderas que el menú) y lee lo mismo que su pantalla.
 */
export function WorkspaceHome() {
  const workspaceId = useCurrentWorkspaceId();
  const slug = useCurrentWorkspaceSlug();
  const { workspace } = useWorkspace(workspaceId);
  // Fase 19: cada tarjeta con la misma decisión que el menú (bandera, cuenta y rol).
  const access = useModuleAccess();
  const { locationId, name, role } = useActiveLocation();
  const uid = useCurrentUserId();
  const byName = useSessionStore((state) => state.user?.displayName ?? state.user?.email ?? null);
  const [restockOpen, setRestockOpen] = useState(false);
  const saleAccess = useSaleAccess();
  const ledger = useLedgerAccess();
  const purchase = usePurchaseAccess();
  const now = useNow();
  const ready = now > 0 && locationId !== null && !access.isLoading;
  const atMain = locationId === MAIN_LOCATION_ID;
  const can = (module: AppModule) => ready && access.isOpen(module);
  const enabled = (module: AppModule) => !access.isLoading && access.isEnabled(module);

  const month = periodRange("month", now);
  const todayFrom = new Date(now).setHours(0, 0, 0, 0);

  // Ventas: el admin de la principal ve todas; quien vende, las de su ubicación.
  const allSales = ledger.seesCosts && enabled("sales");
  const ownSales = !allSales && saleAccess.canSell && enabled("sales");
  const { sales: reportSales } = useReportSales(
    ready && allSales ? workspaceId : null,
    null,
    month.from,
  );
  const { sales: locationSales } = useSales(
    ready && ownSales ? workspaceId : null,
    locationId,
    month.from,
  );
  const sales = allSales ? reportSales : locationSales;
  const costs = useSaleCosts(ready && allSales ? workspaceId : null, month.from);
  const { repairs } = useRepairs(ready && allSales ? workspaceId : null, true);

  const showQuotations = saleAccess.canSell && can("quotations");
  const { quotations } = useQuotations(showQuotations ? workspaceId : null, locationId);

  const showTickets = saleAccess.canSell && can("tickets");
  // Cada ubicación ve sólo sus tickets, la principal también (1-dic-2026).
  const { tickets } = useTickets(showTickets ? workspaceId : null, locationId);

  const showOrders = enabled("purchaseOrders") && purchase.canReceive;
  const { orders } = usePurchaseOrders(showOrders ? workspaceId : null, purchase.seesCosts);

  const showStock = atMain ? can("inventoryGlobal") : can("locationInventory");
  const { stock } = useStock(showStock ? workspaceId : null, atMain ? null : locationId);
  const { products } = useProducts(showStock || showOrders ? workspaceId : null);
  // Fase 24: el mínimo de cada producto en esta ubicación (en la principal, el de la principal).
  const { settings: alertSettings } = useStockAlertSettings(
    showStock ? workspaceId : null,
    locationId,
  );

  const showBalances = enabled("ledger") && ledger.canViewAll;
  const { balances } = useBalances(showBalances ? workspaceId : null);
  const ownBalance = useBalance(
    enabled("ledger") && ledger.ownBranchId ? workspaceId : null,
    ledger.ownBranchId ?? "",
  );
  const { branches } = useBranches(showBalances ? workspaceId : null);

  const showRequests = atMain && can("requests");
  const { requests } = useBranchRequests(showRequests ? workspaceId : null, null);

  if (!ready) {
    return (
      <div className="flex w-full flex-col gap-6">
        <Skeleton className="h-10 w-64" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-28" />
          ))}
        </div>
      </div>
    );
  }

  const today = summarizeSales(sales, todayFrom);
  const thisMonth = summarizeSales(sales, month.from);
  const profit = allSales ? warehouseProfit(sales, costs, repairs, month) : null;
  const owedCents = balances.reduce((sum, balance) => sum + Math.max(balance.balanceCents, 0), 0);
  const debtors = balances
    .filter((balance) => balance.balanceCents > 0)
    .sort((a, b) => b.balanceCents - a.balanceCents);
  const productName = (id: string) =>
    products.find((product) => product.id === id)?.name ?? "Producto";
  const activeIds = new Set(
    products.filter((product) => product.archivedAt === null).map((product) => product.id),
  );
  const low = lowStock(stock, isStockLocation, atMain ? null : [locationId], (productId) =>
    lowStockMinimum(alertSettings, productId),
  ).filter((row) => activeIds.has(row.productId));
  // "Pedir surtido" (D-24.7): sólo en un punto, con lo que falta para el doble del mínimo.
  const canRestock = !atMain && can("requests") && low.length > 0;
  const restockLines = low.slice(0, MAX_REQUEST_LINES).map((row) => ({
    productId: row.productId,
    productName: productName(row.productId),
    // Se pide en la calidad con la que trabaja la bodega (Fase 26).
    condition: receiveDefaultFrom(workspace?.settings),
    qty: restockQty(row.qty, row.min),
  }));
  const openQuotations = pendingQuotations(quotations);
  const toReceive = ordersToReceive(orders);
  const openTickets = tickets.filter((ticket) => !TERMINAL_TICKET_STATUSES.includes(ticket.status));
  const newTickets = openTickets.filter((ticket) => ticket.status === "new").length;
  const pendingRequests = requests.filter(isPending).length;
  const href = (path: string) => `/${slug}${path}`;

  const kpis: Kpi[] = [];
  if (allSales || ownSales) {
    kpis.push(
      {
        label: "Ventas de hoy",
        value: formatCents(today.totalCents),
        hint: plural(today.count, "venta", "ventas"),
        icon: Receipt,
        href: href("/ventas"),
      },
      {
        label: "Ventas del mes",
        value: formatCents(thisMonth.totalCents),
        hint: plural(thisMonth.count, "venta", "ventas"),
        icon: TrendingUp,
        href: href("/ventas"),
      },
    );
  }
  if (profit) {
    kpis.push({
      label: "Ganancia neta del mes",
      value: formatCents(profit.profitCents),
      hint: profit.pendingCost
        ? "Con costos de lote por prorratear"
        : "Ingresos − costo − reparaciones",
      icon: Wallet,
      href: href("/reportes"),
      tone: profit.profitCents < 0 ? "negative" : "positive",
    });
  }
  if (showBalances) {
    kpis.push({
      label: "Te deben los puntos",
      value: formatCents(owedCents),
      hint: plural(debtors.length, "punto con saldo", "puntos con saldo"),
      icon: Wallet,
      href: href("/cuentas"),
    });
  } else if (ownBalance) {
    kpis.push({
      label: "Saldo con la bodega",
      value: formatCents(ownBalance.balanceCents),
      hint: ownBalance.balanceCents > 0 ? "Lo que debes a la bodega" : "Estás al corriente",
      icon: Wallet,
      href: href("/cuentas"),
    });
  }

  const greeting = atMain ? (workspace?.name ?? "Tu bodega") : (name ?? "Tu punto");

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">{greeting}</h1>
        <p className="text-sm text-muted-foreground">
          {atMain ? "Lo que pasa en tu bodega y tus puntos." : "Lo que pasa en este punto."}
        </p>
      </div>

      <HomeQuickActions />

      {restockOpen && uid && locationId && (
        <NewRequestDialog
          workspaceId={workspaceId}
          branchId={locationId}
          branchName={name ?? "Punto"}
          uid={uid}
          byName={byName}
          open
          onClose={() => setRestockOpen(false)}
          initialLines={restockLines}
        />
      )}

      {kpis.length > 0 && (
        <div
          className={cn(
            "grid grid-cols-2 gap-3",
            kpis.length >= 4 ? "lg:grid-cols-4" : kpis.length === 3 && "lg:grid-cols-3",
          )}
        >
          {kpis.map((kpi) => (
            <KpiTile key={kpi.label} kpi={kpi} />
          ))}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {showStock && (
          <Panel
            title="Se está acabando"
            description={`En su mínimo o abajo. El mínimo de cada producto se pone en Existencias (sin él, ${LOW_STOCK_UNITS}).`}
            icon={PackageMinus}
            href={href("/existencias")}
            count={low.length}
            empty="Nada por agotarse. Todo lo que has recibido tiene existencias."
            footer={
              <>
                {canRestock && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="w-fit"
                    onClick={() => setRestockOpen(true)}
                  >
                    <Inbox />
                    Pedir surtido
                  </Button>
                )}
                {(role === "admin" || role === "ventas") && (
                  <LowStockAlertPrefs showEmail={role === "admin"} />
                )}
              </>
            }
          >
            {low.slice(0, LIST_LIMIT).map((row) => (
              <Row
                key={row.productId}
                label={productName(row.productId)}
                value={
                  row.qty === 0
                    ? "Agotado"
                    : `${plural(row.qty, "pieza", "piezas")} · mín. ${row.min}`
                }
                tone={row.qty === 0 ? "negative" : "warning"}
              />
            ))}
          </Panel>
        )}

        {showQuotations && (
          <Panel
            title="Cotizaciones pendientes"
            description="Borradores y emitidas que siguen sin respuesta."
            icon={FileText}
            href={href("/cotizaciones")}
            count={openQuotations.length}
            empty="No hay cotizaciones esperando respuesta."
          >
            {openQuotations.slice(0, LIST_LIMIT).map((quotation) => (
              <Row
                key={quotation.id}
                href={href(`/cotizaciones/${quotation.id}`)}
                label={`${quotation.folio} · ${quotation.customerName ?? "Sin cliente"}`}
                value={formatCents(quotation.totalCents)}
              />
            ))}
          </Panel>
        )}

        {showOrders && (
          <Panel
            title="Por recibir"
            description="Órdenes de compra con mercancía por llegar."
            icon={ClipboardList}
            href={href("/compras")}
            count={toReceive.length}
            empty="No hay órdenes de compra abiertas."
          >
            {toReceive.slice(0, LIST_LIMIT).map((order) => {
              const units = pendingUnits(order);
              return (
                <Row
                  key={order.id}
                  href={href(`/compras/${order.id}`)}
                  label={order.folio}
                  value={
                    units > 0
                      ? `Faltan ${plural(units, "pieza", "piezas")}`
                      : order.lines.some((line) => line.kind === "bundle")
                        ? "Lote por recibir"
                        : "Recibida, falta cerrarla"
                  }
                />
              );
            })}
          </Panel>
        )}

        {showBalances && (
          <Panel
            title="Lo que te deben"
            description="Saldo de cada punto por lo que se le asignó y vendió."
            icon={Wallet}
            href={href("/cuentas")}
            count={debtors.length}
            empty="Ningún punto tiene saldo pendiente."
          >
            {debtors.slice(0, LIST_LIMIT).map((balance) => (
              <Row
                key={balance.branchId}
                label={branches.find((branch) => branch.id === balance.branchId)?.name ?? "Punto"}
                value={formatCents(balance.balanceCents)}
              />
            ))}
          </Panel>
        )}

        {(showTickets || showRequests) && (
          <Panel
            title="Por atender"
            description="Pedidos de la tienda en línea y surtido que piden los puntos."
            icon={Inbox}
            count={(showTickets ? openTickets.length : 0) + pendingRequests}
            empty="No hay pedidos ni solicitudes esperando."
          >
            {showTickets && openTickets.length > 0 && (
              <Row
                href={href("/tickets")}
                icon={TicketIcon}
                label="Pedidos en línea abiertos"
                value={
                  newTickets > 0
                    ? `${openTickets.length} · ${newTickets} nuevos`
                    : String(openTickets.length)
                }
                tone={newTickets > 0 ? "warning" : undefined}
              />
            )}
            {showRequests && pendingRequests > 0 && (
              <Row
                href={href("/solicitudes")}
                icon={Inbox}
                label="Surtido de puntos"
                value={String(pendingRequests)}
                tone="warning"
              />
            )}
          </Panel>
        )}
      </div>
    </div>
  );
}

function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}

type Tone = "positive" | "negative" | "warning";

const TONE_CLASS: Record<Tone, string> = {
  positive: "text-emerald-600 dark:text-emerald-400",
  negative: "text-destructive",
  warning: "text-amber-600 dark:text-amber-400",
};

type Kpi = {
  label: string;
  value: string;
  hint: string;
  icon: LucideIcon;
  href: string;
  tone?: Tone;
};

function KpiTile({ kpi }: { kpi: Kpi }) {
  const Icon = kpi.icon;
  return (
    <Link
      href={kpi.href}
      className="group flex flex-col gap-2 rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/40"
    >
      <span className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        {kpi.label}
        <Icon className="size-4 shrink-0 group-hover:text-primary-text" aria-hidden />
      </span>
      <span
        className={cn(
          "truncate font-mono text-xl font-semibold text-foreground sm:text-2xl",
          kpi.tone && TONE_CLASS[kpi.tone],
        )}
      >
        {kpi.value}
      </span>
      <span className="truncate text-xs text-muted-foreground">{kpi.hint}</span>
    </Link>
  );
}

function Panel({
  title,
  description,
  icon: Icon,
  href,
  count,
  empty,
  children,
  footer,
}: {
  title: string;
  description: string;
  icon: LucideIcon;
  href?: string;
  count: number;
  empty: string;
  children: React.ReactNode;
  /** Acciones bajo la lista (Fase 24: pedir surtido y avisos). */
  footer?: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
      <header className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <Icon className="mt-0.5 size-4 shrink-0 text-primary-text" aria-hidden />
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className="flex items-center gap-2 text-sm font-medium text-foreground">
              {title}
              {count > 0 && (
                <span className="rounded-full bg-muted px-1.5 font-mono text-[11px] leading-5 text-muted-foreground">
                  {count}
                </span>
              )}
            </h2>
            <p className="text-xs text-muted-foreground">{description}</p>
          </div>
        </div>
        {href && (
          <Link
            href={href}
            className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground hover:text-primary-text"
          >
            Ver todo
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        )}
      </header>
      {count === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-3 py-6 text-center text-sm text-muted-foreground">
          {empty}
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-border">{children}</ul>
      )}
      {footer}
    </section>
  );
}

function Row({
  label,
  value,
  href,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  href?: string;
  icon?: LucideIcon;
  tone?: Tone;
}) {
  const content = (
    <>
      <span className="flex min-w-0 items-center gap-2 text-sm text-foreground">
        {Icon && <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
        <span className="truncate">{label}</span>
      </span>
      <span
        className={cn("shrink-0 font-mono text-sm text-muted-foreground", tone && TONE_CLASS[tone])}
      >
        {value}
      </span>
    </>
  );
  return (
    <li>
      {href ? (
        <Link
          href={href}
          className="-mx-2 flex items-center justify-between gap-3 rounded-md px-2 py-2 transition-colors hover:bg-muted/60"
        >
          {content}
        </Link>
      ) : (
        <div className="flex items-center justify-between gap-3 py-2">{content}</div>
      )}
    </li>
  );
}
