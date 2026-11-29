"use client";

import Link from "next/link";
import { useMemo } from "react";
import {
  CONDITION_LABELS,
  isRepairLocation,
  isStockLocation,
  useMovements,
} from "@/entities/inventory";
import { MAIN_LOCATION_ID } from "@/entities/location";
import { productDisplayName } from "@/entities/product";
import { useCurrentWorkspaceSlug } from "@/entities/session";
import type { PieceSelection } from "@/features/inventory";
import { Badge } from "@/shared/ui/badge";
import { Separator } from "@/shared/ui/separator";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/shared/ui/sheet";
import type { PieceAction } from "./actions";
import { MovementList } from "./MovementList";
import { PieceActionsMenu } from "./PieceActionsMenu";
import type { InventoryData } from "./useInventoryData";

/** Un producto en todo el inventario: dónde está, en qué condición, sus series y su historial. */
export function ProductInventorySheet({
  data,
  productId,
  onClose,
  onAction,
}: {
  data: InventoryData;
  productId: string | null;
  onClose: () => void;
  onAction: (action: PieceAction, selection: PieceSelection) => void;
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
            <h3 className="text-sm font-medium text-foreground">Dónde está</h3>
            {rows.length === 0 && (
              <p className="text-sm text-muted-foreground">No hay piezas de este producto.</p>
            )}
            {rows.map((row) => (
              <div
                key={row.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2"
              >
                <div className="flex min-w-0 flex-col">
                  <span className="truncate text-sm text-foreground">
                    {data.locationLabel(row.locationId)}
                  </span>
                  <Badge variant="outline" className="w-fit">
                    {CONDITION_LABELS[row.condition]}
                  </Badge>
                </div>
                <div className="flex items-center gap-1">
                  <span className="font-mono text-lg text-foreground">{row.qty}</span>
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
