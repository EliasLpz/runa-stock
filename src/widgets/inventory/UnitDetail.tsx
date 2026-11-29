"use client";

import { ArrowLeft, RefreshCcw, Trash2, Wrench } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import {
  CONDITION_LABELS,
  isRepairLocation,
  useMovements,
  useUnit,
  useUnitCost,
} from "@/entities/inventory";
import { MAIN_LOCATION_ID } from "@/entities/location";
import { productDisplayName } from "@/entities/product";
import { usePurchaseOrder } from "@/entities/purchase-order";
import { useCurrentWorkspaceSlug } from "@/entities/session";
import { usePurchaseAccess } from "@/entities/team";
import {
  ReclassifyDialog,
  SendToRepairDialog,
  WriteOffDialog,
  type PieceSelection,
} from "@/features/inventory";
import { formatCents } from "@/shared/lib/format";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Skeleton } from "@/shared/ui/skeleton";
import type { PieceAction } from "./actions";
import { MovementList } from "./MovementList";
import { useInventoryData } from "./useInventoryData";

const STATUS_LABELS = {
  in_stock: "En inventario",
  assigned: "Asignada",
  sold: "Vendida",
  written_off: "Dada de baja",
} as const;

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm text-foreground">{children}</dd>
    </div>
  );
}

/** Ficha de una unidad serializada: serie, estado, ubicación, compra, costo (admin) e historial. */
export function UnitDetail({ unitId }: { unitId: string }) {
  const slug = useCurrentWorkspaceSlug();
  const data = useInventoryData();
  const { access, workspaceId } = data;
  const purchase = usePurchaseAccess();
  const { unit, isLoading } = useUnit(access.canView ? workspaceId : null, unitId);
  const cost = useUnitCost(access.seesCosts ? workspaceId : null, unitId);
  const { order } = usePurchaseOrder(
    purchase.canReceive && unit?.purchaseOrderId ? workspaceId : null,
    unit?.purchaseOrderId ?? "",
    purchase.seesCosts,
  );
  const { movements, isLoading: loadingMovements } = useMovements(
    access.canView ? workspaceId : null,
    { unitId },
  );
  const [action, setAction] = useState<PieceAction | null>(null);
  const [actionKey, setActionKey] = useState(0);

  if (!access.canView) {
    return (
      <p className="mx-auto max-w-md text-center text-sm text-muted-foreground">
        La ficha de unidades es de la bodega principal.
      </p>
    );
  }
  if (isLoading) return <Skeleton className="mx-auto h-80 w-full max-w-3xl" />;
  if (!unit) {
    return (
      <p className="mx-auto max-w-md text-center text-sm text-muted-foreground">
        Esta unidad no existe o no tienes acceso.
      </p>
    );
  }

  const product = data.productsById[unit.productId];
  const name = product ? productDisplayName(product) : "Producto";
  const movable =
    access.canMove && unit.status === "in_stock" && !isRepairLocation(unit.locationId);
  const selection: PieceSelection = { kind: "units", productName: name, units: [unit] };
  const open = (next: PieceAction) => {
    setActionKey((key) => key + 1);
    setAction(next);
  };

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <Button asChild variant="ghost" size="sm" className="w-fit">
        <Link href={`/${slug}/inventario`}>
          <ArrowLeft />
          Inventario
        </Link>
      </Button>

      <div className="flex flex-col gap-2">
        <p className="text-sm text-muted-foreground">{name}</p>
        <h1 className="font-mono text-2xl font-semibold tracking-tight text-foreground">
          {unit.serial}
        </h1>
        <div className="flex flex-wrap gap-2">
          <Badge>{STATUS_LABELS[unit.status]}</Badge>
          <Badge variant="outline">{CONDITION_LABELS[unit.condition]}</Badge>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-4 rounded-2xl border border-border bg-card p-4 sm:grid-cols-3">
        <Field label="Ubicación">{data.locationLabel(unit.locationId)}</Field>
        <Field label="Recibida">
          <span className="font-mono">{new Date(unit.receivedAt).toLocaleDateString("es-MX")}</span>
        </Field>
        <Field label="Orden de compra">
          {unit.purchaseOrderId && purchase.canReceive ? (
            <Link
              href={`/${slug}/compras/${unit.purchaseOrderId}`}
              className="font-mono hover:underline"
            >
              {order?.folio ?? "Ver orden"}
            </Link>
          ) : (
            <span className="text-muted-foreground">—</span>
          )}
        </Field>
        {access.seesCosts && (
          <>
            <Field label="Costo de compra">
              <span className="font-mono">
                {cost ? formatCents(cost.costCents) : "—"}
                {cost?.pending && <span className="text-muted-foreground"> (sin prorratear)</span>}
              </span>
            </Field>
            <Field label="Reparaciones">
              <span className="font-mono">{cost ? formatCents(cost.repairCostsCents) : "—"}</span>
            </Field>
            <Field label="Costo total">
              <span className="font-mono">
                {cost ? formatCents(cost.costCents + cost.repairCostsCents) : "—"}
              </span>
            </Field>
          </>
        )}
        {unit.writeOffReason && <Field label="Motivo de la baja">{unit.writeOffReason}</Field>}
      </dl>

      {movable && (
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => open("reclassify")}>
            <RefreshCcw />
            Reclasificar
          </Button>
          {unit.locationId === MAIN_LOCATION_ID && (
            <Button variant="outline" onClick={() => open("repair")}>
              <Wrench />
              Mandar a reparar
            </Button>
          )}
          <Button variant="outline" onClick={() => open("writeOff")}>
            <Trash2 />
            Dar de baja
          </Button>
        </div>
      )}
      {isRepairLocation(unit.locationId) && access.canMove && (
        <p className="rounded-lg bg-muted p-3 text-sm text-foreground">
          Está con el técnico. Se recibe de vuelta desde{" "}
          <Link href={`/${slug}/reparaciones`} className="underline">
            Reparaciones
          </Link>
          .
        </p>
      )}

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-foreground">Historial</h2>
        <MovementList
          movements={movements}
          isLoading={loadingMovements}
          locationLabel={data.locationLabel}
        />
      </section>

      <ReclassifyDialog
        key={`r-${actionKey}`}
        workspaceId={workspaceId}
        selection={action === "reclassify" ? selection : null}
        onClose={() => setAction(null)}
      />
      <SendToRepairDialog
        key={`p-${actionKey}`}
        workspaceId={workspaceId}
        selection={action === "repair" ? selection : null}
        suppliers={data.suppliers}
        onClose={() => setAction(null)}
      />
      <WriteOffDialog
        key={`w-${actionKey}`}
        workspaceId={workspaceId}
        selection={action === "writeOff" ? selection : null}
        onClose={() => setAction(null)}
      />
    </div>
  );
}
