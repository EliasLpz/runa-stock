"use client";

import { ArrowLeft, Pencil, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { PAYMENT_MODE_LABELS, useBranches } from "@/entities/branch";
import { useLiveUnits, useStock, ConditionBadge } from "@/entities/inventory";
import { useProducts, type Product } from "@/entities/product";
import { usePricingMap, useProductCostMap } from "@/entities/product-pricing";
import { useCurrentWorkspaceId } from "@/entities/session";
import { useInventoryAccess, useTransferAccess } from "@/entities/team";
import { lineOutstanding, TRANSFER_STATUS_LABELS, useTransfer } from "@/entities/transfer";
import {
  buildDraftLines,
  cancelTransfer,
  ReceiveTransferDialog,
  RemisionButton,
  ReturnTransferDialog,
  TransferDialog,
} from "@/features/transfers";
import { formatCents } from "@/shared/lib/format";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/shared/ui/alert-dialog";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Skeleton } from "@/shared/ui/skeleton";

function dateTime(ms: number | null) {
  return ms
    ? new Date(ms).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" })
    : "—";
}

/** Una asignación: líneas, estado, devoluciones y lo que se puede hacer según quién la ve. */
export function TransferDetail({ transferId, backHref }: { transferId: string; backHref: string }) {
  const workspaceId = useCurrentWorkspaceId();
  const access = useTransferAccess();
  const { transfer, isLoading } = useTransfer(workspaceId, transferId);
  const { products } = useProducts(workspaceId);
  const productsById = Object.fromEntries(products.map((p) => [p.id, p])) as Record<
    string,
    Product | undefined
  >;
  // Para editar un borrador hace falta lo que hay en la principal (sólo quien asigna).
  const editor = access.canAssign && transfer?.status === "draft" ? workspaceId : null;
  const { stock } = useStock(editor, null);
  const { units } = useLiveUnits(editor);
  const { branches } = useBranches(editor);
  const { pricing } = usePricingMap(editor);
  const { seesCosts } = useInventoryAccess();
  const { costs } = useProductCostMap(seesCosts ? editor : null);
  const [dialog, setDialog] = useState<"edit" | "receive" | "return" | null>(null);
  const [dialogKey, setDialogKey] = useState(0);

  if (isLoading) return <Skeleton className="h-80 w-full" />;
  if (!transfer) {
    return (
      <p className="mx-auto max-w-md text-center text-sm text-muted-foreground">
        Esta asignación no existe o no tienes acceso.
      </p>
    );
  }

  const mine = !access.atMain && access.locationId === transfer.toLocationId;
  const canReceive = transfer.status === "sent" && mine && access.canReceive;
  const canReturn =
    (transfer.status === "sent" || transfer.status === "received") &&
    mine &&
    access.canReturn &&
    transfer.lines.some((line) => lineOutstanding(line) > 0);
  const open = (next: "edit" | "receive" | "return") => {
    setDialogKey((key) => key + 1);
    setDialog(next);
  };

  return (
    <div className="flex w-full flex-col gap-6">
      <Button asChild variant="ghost" size="sm" className="w-fit">
        <Link href={backHref}>
          <ArrowLeft />
          Volver
        </Link>
      </Button>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="font-mono text-2xl font-semibold tracking-tight text-foreground">
            {transfer.folio}
          </h1>
          <p className="text-sm text-muted-foreground">
            Para <span className="text-foreground">{transfer.toLocationName}</span> ·{" "}
            {PAYMENT_MODE_LABELS[transfer.paymentMode]}
          </p>
        </div>
        <Badge>{TRANSFER_STATUS_LABELS[transfer.status]}</Badge>
      </div>

      <div className="flex flex-wrap gap-2">
        {transfer.status === "draft" && access.canAssign && (
          <>
            <Button onClick={() => open("edit")}>
              <Pencil />
              Editar y enviar
            </Button>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline">
                  <X />
                  Cancelar borrador
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>¿Cancelar {transfer.folio}?</AlertDialogTitle>
                  <AlertDialogDescription>
                    El borrador queda cancelado; no se movió ninguna pieza.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>No</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={async () => {
                      try {
                        await cancelTransfer(workspaceId, transfer.id);
                        toast.success("Borrador cancelado");
                      } catch (error) {
                        toast.error(error instanceof Error ? error.message : "No se pudo cancelar");
                      }
                    }}
                  >
                    Sí, cancelar
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </>
        )}
        {canReceive && <Button onClick={() => open("receive")}>Recibir</Button>}
        {canReturn && (
          <Button variant="outline" onClick={() => open("return")}>
            {transfer.status === "sent" ? "Rechazar piezas" : "Devolver"}
          </Button>
        )}
        {transfer.status !== "draft" && transfer.status !== "cancelled" && (
          <RemisionButton transfer={transfer} from="Bodega principal" />
        )}
      </div>

      {transfer.status === "sent" && !mine && (
        <p className="text-sm text-muted-foreground">
          En camino. La recibe o rechaza {transfer.toLocationName} desde su sesión; la bodega no
          puede darla por recibida.
        </p>
      )}

      <ul className="flex flex-col gap-2">
        {transfer.lines.map((line) => (
          <li
            key={line.lineId}
            className="flex items-start justify-between gap-3 rounded-xl border border-border bg-card p-3"
          >
            <div className="flex min-w-0 flex-col">
              <span className="font-medium text-foreground">{line.productName}</span>
              <span className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                <ConditionBadge condition={line.condition} />
                {line.returnedQty > 0 && ` · ${line.returnedQty} devuelta(s)`}
                {line.soldQty > 0 && ` · ${line.soldQty} vendida(s)`}
              </span>
              {line.serials.length > 0 && (
                <span className="truncate font-mono text-xs text-muted-foreground">
                  {line.serials.join(", ")}
                </span>
              )}
            </div>
            <div className="flex flex-col items-end">
              <span className="font-mono text-foreground">
                {line.qty} × {formatCents(line.branchPriceCents)}
              </span>
              <span className="font-mono text-sm text-muted-foreground">
                {formatCents(line.qty * line.branchPriceCents)}
              </span>
            </div>
          </li>
        ))}
      </ul>
      <p className="text-right text-sm text-muted-foreground">
        Total{" "}
        <span className="font-mono text-lg text-foreground">
          {formatCents(transfer.totalCents)}
        </span>
      </p>

      <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-xs text-muted-foreground">Creada</dt>
          <dd className="text-foreground">
            {dateTime(transfer.createdAt)} · {transfer.createdByName ?? "—"}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Enviada</dt>
          <dd className="text-foreground">
            {dateTime(transfer.sentAt)}
            {transfer.sentByName ? ` · ${transfer.sentByName}` : ""}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Recibida</dt>
          <dd className="text-foreground">
            {dateTime(transfer.receivedAt)}
            {transfer.receivedByName ? ` · ${transfer.receivedByName}` : ""}
          </dd>
        </div>
      </dl>
      {transfer.notes && <p className="text-sm text-foreground">“{transfer.notes}”</p>}

      {transfer.returns.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-medium text-foreground">Devoluciones</h2>
          {transfer.returns.map((entry, index) => (
            <div key={index} className="rounded-lg border border-border bg-card p-3 text-sm">
              <div className="flex justify-between gap-2">
                <span className="text-foreground">
                  {entry.lines.reduce((sum, line) => sum + line.qty, 0)} pieza(s)
                </span>
                <span className="font-mono text-muted-foreground">
                  {formatCents(entry.amountCents)}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                {dateTime(entry.at)} · {entry.byName ?? "—"}
                {entry.reason ? ` · “${entry.reason}”` : ""}
              </p>
            </div>
          ))}
        </section>
      )}

      {dialog === "edit" && (
        <TransferDialog
          key={`edit-${dialogKey}`}
          workspaceId={workspaceId}
          open
          onClose={() => setDialog(null)}
          branches={branches}
          productsById={productsById}
          directPrices={pricing}
          costs={seesCosts ? costs : undefined}
          transferId={transfer.id}
          initialBranchId={transfer.toLocationId}
          initialPaymentMode={transfer.paymentMode}
          initialNotes={transfer.notes}
          seeds={buildDraftLines(
            transfer.lines.map((line) => ({
              productId: line.productId,
              condition: line.condition,
              preset: { qty: line.qty, unitIds: line.unitIds, priceCents: line.branchPriceCents },
            })),
            { productsById, stock, units },
          )}
        />
      )}
      <ReceiveTransferDialog
        key={`receive-${dialogKey}`}
        workspaceId={workspaceId}
        transfer={transfer}
        productsById={productsById}
        open={dialog === "receive"}
        onClose={() => setDialog(null)}
      />
      <ReturnTransferDialog
        key={`return-${dialogKey}`}
        workspaceId={workspaceId}
        transfer={transfer}
        open={dialog === "return"}
        onClose={() => setDialog(null)}
      />
    </div>
  );
}
