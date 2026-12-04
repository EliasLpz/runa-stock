"use client";

import { ShoppingCart } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import {
  CONDITION_LABELS,
  isRepairLocation,
  isStockLocation,
  useMovements,
  ConditionBadge,
} from "@/entities/inventory";
import { MAIN_LOCATION_ID } from "@/entities/location";
import { productDisplayName } from "@/entities/product";
import { priceTiersOf, type ProductPricing } from "@/entities/product-pricing";
import { useCurrentWorkspaceSlug } from "@/entities/session";
import type { PieceSelection } from "@/features/inventory";
import type { AddToCartTarget } from "@/features/sales";
import { formatCents } from "@/shared/lib/format";
import { Button } from "@/shared/ui/button";

import { Separator } from "@/shared/ui/separator";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/shared/ui/sheet";
import type { PieceAction } from "./actions";
import { MovementList } from "./MovementList";
import { PieceActionsMenu } from "./PieceActionsMenu";
import type { InventoryData } from "./useInventoryData";

/**
 * Un producto en todo el inventario: sus precios, dónde está, en qué condición, sus series y su
 * historial. Desde el 4-dic-2026 (pedido de Charly) enseña los precios y deja mandar al carrito de
 * la venta rápida lo de la ubicación activa.
 */
export function ProductInventorySheet({
  data,
  productId,
  onClose,
  onAction,
  pricing,
  costs,
  onAddToCart,
  sellsHere = () => false,
}: {
  data: InventoryData;
  productId: string | null;
  onClose: () => void;
  onAction: (action: PieceAction, selection: PieceSelection) => void;
  /** Preferente y mayoreo (sólo si quien ve puede leerlos). */
  pricing?: Record<string, ProductPricing | undefined>;
  /** Costo promedio (sólo el admin de la principal). */
  costs?: Record<string, number | null | undefined>;
  onAddToCart?: (target: AddToCartTarget) => void;
  sellsHere?: (entry: { locationId: string; condition: string }) => boolean;
}) {
  const slug = useCurrentWorkspaceSlug();
  const product = productId ? data.productsById[productId] : undefined;
  const { movements, isLoading } = useMovements(
    data.access.canView ? data.workspaceId : null,
    productId ? { productId } : null,
  );
  const rows = useMemo(
    () =>
      data.stock
        .filter((entry) => entry.productId === productId && entry.qty !== 0)
        .sort(
          (a, b) =>
            a.locationId.localeCompare(b.locationId) || a.condition.localeCompare(b.condition),
        ),
    [data.stock, productId],
  );
  const units = useMemo(
    () =>
      data.units
        .filter((unit) => unit.productId === productId)
        .sort((a, b) => a.serial.localeCompare(b.serial)),
    [data.units, productId],
  );
  const total = rows.reduce((sum, row) => sum + row.qty, 0);
  const name = product ? productDisplayName(product) : "Producto";
  const tiers = priceTiersOf(productId ? pricing?.[productId] : undefined);
  const cost = productId && costs ? (costs[productId] ?? null) : null;
  const priceRows: { label: string; cents: number | null; hint?: string }[] = [
    { label: "Público", cents: product?.publicPriceCents ?? null },
    ...(pricing
      ? [
          { label: "Preferente", cents: tiers.preferredCents },
          {
            label: "Mayoreo",
            cents: tiers.wholesaleCents,
            hint:
              tiers.wholesaleMinQty !== null ? `desde ${tiers.wholesaleMinQty} piezas` : undefined,
          },
        ]
      : []),
    ...(costs ? [{ label: "Costo promedio", cents: cost }] : []),
  ];

  return (
    <Sheet open={productId !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>{name}</SheetTitle>
          <SheetDescription>
            <span className="font-mono">{total}</span> pieza(s) en inventario
            {product?.serialized ? " · por serie" : " · por cantidad"}
          </SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-5 px-4 pb-6">
          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-medium text-foreground">Precios</h3>
            <dl className="grid grid-cols-2 gap-2">
              {priceRows.map((row) => (
                <div
                  key={row.label}
                  className="flex flex-col rounded-lg border border-border bg-card px-3 py-2"
                >
                  <dt className="text-xs text-muted-foreground">{row.label}</dt>
                  <dd className="font-mono text-foreground">
                    {row.cents !== null ? formatCents(row.cents) : "—"}
                  </dd>
                  {row.hint && row.cents !== null && (
                    <dd className="text-xs text-muted-foreground">{row.hint}</dd>
                  )}
                </div>
              ))}
            </dl>
            <p className="text-xs text-muted-foreground">
              El precio de cada calidad en cada lugar se pone en Existencias.
            </p>
          </section>

          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-medium text-foreground">Dónde está</h3>
            {rows.length === 0 && (
              <p className="text-sm text-muted-foreground">No hay piezas de este producto.</p>
            )}
            {rows.map((row) => (
              <div
                key={row.id}
                className="flex flex-col gap-1 rounded-lg border border-border bg-card px-3 py-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-col items-start">
                    <span className="truncate text-sm text-foreground">
                      {data.locationLabel(row.locationId)}
                    </span>
                    <ConditionBadge condition={row.condition} />
                  </div>
                  <span className="font-mono text-lg text-foreground">{row.qty}</span>
                </div>
                {/* Las acciones abajo: a la derecha apretaban el nombre del lugar (4-dic-2026). */}
                <div className="flex flex-wrap items-center justify-end gap-1 empty:hidden">
                  {onAddToCart && row.qty > 0 && sellsHere(row) && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        onAddToCart({ productId: row.productId, condition: row.condition })
                      }
                    >
                      <ShoppingCart />
                      Al carrito
                    </Button>
                  )}
                  {data.access.canMove &&
                    product &&
                    !product.serialized &&
                    row.qty > 0 &&
                    isStockLocation(row.locationId) &&
                    row.condition !== "in_repair" && (
                      <PieceActionsMenu
                        canRepair={row.locationId === MAIN_LOCATION_ID}
                        onAction={onAction}
                        selection={{
                          kind: "quantity",
                          productId: row.productId,
                          productName: name,
                          condition: row.condition,
                          locationId: row.locationId,
                          available: row.qty,
                        }}
                      />
                    )}
                </div>
              </div>
            ))}
          </section>

          {product?.serialized && (
            <section className="flex flex-col gap-2">
              <h3 className="text-sm font-medium text-foreground">Series</h3>
              {units.length === 0 && (
                <p className="text-sm text-muted-foreground">Sin unidades en inventario.</p>
              )}
              {units.map((unit) => (
                <div
                  key={unit.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2"
                >
                  <Link
                    href={`/${slug}/inventario/unidades/${unit.id}`}
                    className="flex min-w-0 flex-col hover:underline"
                  >
                    <span className="truncate font-mono text-sm text-foreground">
                      {unit.serial}
                    </span>
                    <span className="truncate text-xs text-muted-foreground">
                      {data.locationLabel(unit.locationId)} · {CONDITION_LABELS[unit.condition]}
                    </span>
                  </Link>
                  {data.access.canMove &&
                    unit.status === "in_stock" &&
                    !isRepairLocation(unit.locationId) && (
                      <PieceActionsMenu
                        canRepair={unit.locationId === MAIN_LOCATION_ID}
                        onAction={onAction}
                        selection={{ kind: "units", productName: name, units: [unit] }}
                      />
                    )}
                </div>
              ))}
            </section>
          )}

          <Separator />
          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-medium text-foreground">Historial</h3>
            <MovementList
              movements={movements}
              isLoading={isLoading}
              locationLabel={data.locationLabel}
            />
          </section>
        </div>
      </SheetContent>
    </Sheet>
  );
}
