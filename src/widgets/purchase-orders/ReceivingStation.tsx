"use client";

import {
  ArrowLeft,
  Boxes,
  Camera,
  ClipboardCheck,
  Loader2,
  Minus,
  Package,
  Plus,
  Undo2,
  WifiOff,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { CONDITION_LABELS, useReceiveDefault, type ReceiveCondition } from "@/entities/inventory";
import { productDisplayName, useProducts, type Product } from "@/entities/product";
import {
  pendingQty,
  usePurchaseOrder,
  type CountedBy,
  type PurchaseOrder,
} from "@/entities/purchase-order";
import { useCurrentWorkspaceId, useCurrentWorkspaceSlug } from "@/entities/session";
import { useSuppliers } from "@/entities/supplier";
import { useCatalogAccess, usePurchaseAccess } from "@/entities/team";
import { ProductFormDialog } from "@/features/products";
import { LineCostEditor } from "@/features/purchase-orders";
import { ClassifyDialog, countPending, unclassifyPieces } from "@/features/receiving";
import {
  CameraScanner,
  prefersPhysicalKeyboard,
  readScannerMode,
  ScannerInput,
  writeScannerMode,
  type ScannerMode,
} from "@/features/scanner";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
import { cn } from "@/shared/lib/utils";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Combobox } from "@/shared/ui/combobox";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/responsive-dialog";
import { Skeleton } from "@/shared/ui/skeleton";
import { HelpHint } from "@/shared/ui/help-hint";

type Line = PurchaseOrder["lines"][number];

function lineTitle(line: Line, productsById: Record<string, Product>): string {
  const product = line.productId ? productsById[line.productId] : undefined;
  return product ? productDisplayName(product) : line.label;
}

/** Productos de la línea: lo contado y lo clasificado, en el orden en que aparecieron. */
function lineRows(line: Line) {
  const ids: string[] = [];
  const add = (id: string | null) => {
    if (id && !ids.includes(id)) ids.push(id);
  };
  if (line.kind === "item") add(line.productId);
  line.pending.forEach((entry) => add(entry.productId));
  line.classified.forEach((entry) => add(entry.productId));
  return ids.map((productId) => ({
    productId,
    pending: line.pending.find((entry) => entry.productId === productId)?.qty ?? 0,
    classified: line.classified.filter((entry) => entry.productId === productId),
    countedBy: line.countedBy.filter((entry) => entry.productId === productId),
  }));
}

/** "Contaron: Toño 5 · Lalo 3" (Ajustes 10): quién contó cada producto, con varios a la vez. */
function CountedByNote({ entries }: { entries: CountedBy[] }) {
  if (entries.length === 0) return null;
  return (
    <span className="text-xs text-muted-foreground">
      Contaron:{" "}
      {entries.map((entry, index) => (
        <span key={entry.uid}>
          {index > 0 && " · "}
          {entry.name?.split(" (")[0] ?? "Alguien"} {entry.qty < 0 && "quitó "}
          <span className="font-mono">{Math.abs(entry.qty)}</span>
        </span>
      ))}
    </span>
  );
}

/**
 * Por revisar, editable: guarda al salir del campo o con Enter; − y + guardan al momento. Con
 * varios contando a la vez (Ajustes 10), escribir un número manda la **diferencia** contra lo que
 * había al empezar a escribir, así no se pisa lo que otro sumó mientras tanto.
 */
function CountCell({
  value,
  disabled,
  label,
  onCommit,
}: {
  value: number;
  disabled: boolean;
  label: string;
  onCommit: (next: { delta: number }) => void;
}) {
  const [draft, setDraft] = useState<{ text: string; base: number } | null>(null);
  const commit = () => {
    if (draft === null) return;
    const next = Number.parseInt(draft.text, 10);
    setDraft(null);
    if (!Number.isNaN(next) && next !== draft.base) onCommit({ delta: next - draft.base });
  };
  return (
    <div className="flex items-center gap-1">
      <Button
        type="button"
        size="icon"
        variant="outline"
        className="size-8"
        aria-label={`Una menos de ${label}`}
        disabled={disabled || value === 0}
        onClick={() => onCommit({ delta: -1 })}
      >
        <Minus />
      </Button>
      <Input
        inputMode="numeric"
        aria-label={`Por revisar de ${label}`}
        className="h-8 w-16 text-center font-mono"
        disabled={disabled}
        value={draft?.text ?? String(value)}
        onChange={(event) =>
          setDraft({ text: event.target.value.replace(/\D/g, ""), base: draft?.base ?? value })
        }
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commit();
          }
        }}
      />
      <Button
        type="button"
        size="icon"
        variant="outline"
        className="size-8"
        aria-label={`Una más de ${label}`}
        disabled={disabled}
        onClick={() => onCommit({ delta: 1 })}
      >
        <Plus />
      </Button>
    </div>
  );
}

type UndoTarget = { productId: string; condition: ReceiveCondition; qty: number };

/**
 * Recepción en dos pasos (Ajustes 4, "contar primero, revisar a tu ritmo"). Contar: cada escaneo
 * (pistola por defecto, cámara si se pide) suma una pieza "por revisar", que todavía no está en el
 * inventario y se corrige con − y +. Clasificar: cuando se prueba, se reparte entre bueno, con
 * detalle, reparable, merma o para piezas (las de por unidad, con su serie) y entra al inventario.
 * Lo clasificado por error se regresa a por revisar mientras la orden siga abierta. Sin conexión
 * no se cuenta (D-4).
 */
export function ReceivingStation({ orderId }: { orderId: string }) {
  const workspaceId = useCurrentWorkspaceId();
  const slug = useCurrentWorkspaceSlug();
  const access = usePurchaseAccess();
  const catalog = useCatalogAccess();
  const { isOffline } = useNetworkStatus();
  const house = useReceiveDefault(workspaceId);
  const { order, isLoading } = usePurchaseOrder(workspaceId, orderId, access.seesCosts);
  const { products } = useProducts(workspaceId);
  const { suppliers } = useSuppliers(catalog.canSeeSuppliers ? workspaceId : null);
  const productsById = useMemo(
    () => Object.fromEntries(products.map((product) => [product.id, product])),
    [products],
  ) as Record<string, Product>;

  const [selectedLineId, setSelectedLineId] = useState<string | null>(null);
  /** Alta rápida: por un código que no existe o por un nombre buscado. */
  const [quickCreate, setQuickCreate] = useState<{ code?: string; name?: string } | null>(null);
  const [classifying, setClassifying] = useState<string | null>(null);
  const [undo, setUndo] = useState<UndoTarget | null>(null);
  const [undoQty, setUndoQty] = useState("1");
  const [busy, setBusy] = useState(0);
  const [mode, setMode] = useState<ScannerMode>(() =>
    typeof window === "undefined" ? "gun" : readScannerMode(),
  );
  const scannerRef = useRef<HTMLInputElement>(null);

  if (isLoading) return <Skeleton className="h-96 w-full" />;
  if (!order) {
    return (
      <p className="mx-auto max-w-md text-center text-sm text-muted-foreground">
        Esta orden no existe o no tienes acceso.
      </p>
    );
  }

  const line =
    order.lines.find((candidate) => candidate.lineId === selectedLineId) ?? order.lines[0];
  const lineProduct = line?.productId ? productsById[line.productId] : undefined;
  const closed = order.status === "closed";
  const disabled = closed || isOffline || !access.canReceive;
  const rows = line ? lineRows(line) : [];
  const classifyingProduct = classifying ? productsById[classifying] : undefined;
  const classifyingPending = rows.find((row) => row.productId === classifying)?.pending ?? 0;

  function refocus() {
    // Con la cámara no se enfoca: en el teléfono abriría el teclado encima de la vista.
    if (mode !== "gun" && !prefersPhysicalKeyboard()) return;
    window.setTimeout(() => scannerRef.current?.focus(), 0);
  }

  function changeMode(next: ScannerMode) {
    setMode(next);
    writeScannerMode(next);
    refocus();
  }

  async function count(productId: string, change: { delta: number }) {
    if (!line || !order) return;
    setBusy((value) => value + 1);
    try {
      await countPending({
        workspaceId,
        orderId: order.id,
        lineId: line.lineId,
        productId,
        ...change,
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo contar");
    } finally {
      setBusy((value) => value - 1);
    }
  }

  function handleScan(code: string) {
    if (!line || disabled) return;
    const match = products.find((product) => product.barcodes.includes(code));
    if (line.kind === "item") {
      if (!lineProduct) return;
      if (match && match.id !== lineProduct.id) {
        toast.error(`Ese código es de “${match.name}”, no de esta línea`);
        refocus();
        return;
      }
      void count(lineProduct.id, { delta: 1 });
      refocus();
      return;
    }
    if (!match) {
      if (catalog.canEdit) setQuickCreate({ code });
      else toast.error(`El código ${code} no está en el catálogo`);
      return;
    }
    if (match.archivedAt) {
      toast.error(`“${match.name}” está archivado`);
      return;
    }
    void count(match.id, { delta: 1 });
    refocus();
  }

  async function confirmUndo() {
    if (!undo || !line || !order) return;
    const qty = Math.min(undo.qty, Math.max(1, Number.parseInt(undoQty, 10) || 1));
    setBusy((value) => value + 1);
    try {
      await unclassifyPieces({
        workspaceId,
        orderId: order.id,
        lineId: line.lineId,
        productId: undo.productId,
        condition: undo.condition,
        qty,
      });
      toast.success(`${qty} pieza(s) de regreso a por revisar`);
      setUndo(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo deshacer");
    } finally {
      setBusy((value) => value - 1);
    }
  }

  const activeProducts = products.filter((product) => !product.archivedAt);
  const totalPending = order.lines.reduce((sum, candidate) => sum + pendingQty(candidate), 0);

  return (
    <div className="flex w-full flex-col gap-5 pb-8">
      <div className="flex items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link href={`/${slug}/compras/${order.id}`}>
            <ArrowLeft />
            <span className="font-mono">{order.folio}</span>
          </Link>
        </Button>
        <div className="flex items-center gap-2">
          {busy > 0 && (
            <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Guardando" />
          )}
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Contar y revisar</h1>
        <p className="text-sm text-muted-foreground">
          Cuenta lo que llegó; después clasifica lo que pruebes y entra al inventario.{" "}
          <HelpHint label="Cómo se recibe">
            Lo contado queda <strong className="font-medium">por revisar</strong> y todavía no está
            en el inventario, así que corregirlo es sólo cambiar el número. Después, a tu ritmo,
            clasifica lo que pruebes: eso entra al inventario y ya se vende. Varias personas pueden
            contar esta orden a la vez: cada quien suma al mismo conteo.
          </HelpHint>
          {totalPending > 0 && (
            <>
              {" "}
              Hay <span className="font-mono text-foreground">{totalPending}</span> por revisar en
              la orden.
            </>
          )}
        </p>
      </div>

      {closed && (
        <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">
          La orden está cerrada: ya no se cuenta ni se clasifica.
        </p>
      )}
      {isOffline && (
        <p className="flex items-center gap-2 rounded-lg bg-muted p-3 text-sm text-foreground">
          <WifiOff className="size-4" aria-hidden />
          Sin conexión: se pausa hasta que vuelva el internet.
        </p>
      )}

      {order.lines.length > 1 && (
        <div role="tablist" aria-label="Líneas" className="flex gap-2 overflow-x-auto pb-1">
          {order.lines.map((candidate) => {
            const selected = candidate.lineId === line?.lineId;
            const toReview = pendingQty(candidate);
            const counted = candidate.receivedQty + toReview;
            return (
              <button
                key={candidate.lineId}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => {
                  setSelectedLineId(candidate.lineId);
                  refocus();
                }}
                className={cn(
                  "flex min-w-44 shrink-0 flex-col gap-1 rounded-xl border p-3 text-left",
                  selected ? "border-primary bg-card" : "border-border bg-muted/40",
                )}
              >
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  {candidate.kind === "bundle" ? (
                    <Boxes className="size-3.5" aria-hidden />
                  ) : (
                    <Package className="size-3.5" aria-hidden />
                  )}
                  {candidate.kind === "bundle" ? "Lote surtido" : "Piezas"}
                </span>
                <span className="truncate text-sm font-medium text-foreground">
                  {lineTitle(candidate, productsById)}
                </span>
                <span className="font-mono text-sm text-foreground">
                  {counted}
                  {candidate.qty !== null && (
                    <span className="text-muted-foreground"> / {candidate.qty}</span>
                  )}{" "}
                  <span className="font-sans text-xs text-muted-foreground">contadas</span>
                </span>
                {toReview > 0 && (
                  <span className="text-xs text-muted-foreground">
                    <span className="font-mono">{toReview}</span> por revisar
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {line && (
        <section className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-4">
          <header className="flex flex-col gap-0.5">
            <h2 className="flex items-center gap-1.5 text-sm font-medium text-foreground">
              {line.kind === "bundle" ? (
                <Boxes className="size-4" aria-hidden />
              ) : (
                <Package className="size-4" aria-hidden />
              )}
              {lineTitle(line, productsById)}
            </h2>
            <p className="text-xs text-muted-foreground">
              {line.kind === "bundle"
                ? "Lote surtido: escanea cada pieza o agrega los productos sin código; trae lo que sea, también de los que se rastrean por unidad (la serie se pide al clasificar)."
                : `Esperadas: ${line.qty ?? "—"}. Cada escaneo suma una.`}
            </p>
            {line.kind === "item" && access.seesCosts && (
              <LineCostEditor
                key={line.lineId}
                workspaceId={workspaceId}
                orderId={order.id}
                line={line}
                disabled={disabled}
              />
            )}
          </header>

          <div className="flex flex-col gap-2">
            <div className="flex gap-2">
              <ScannerInput
                ref={scannerRef}
                className="flex-1"
                onScan={handleScan}
                disabled={disabled}
                placeholder="Escanea para contar una pieza"
                aria-label="Código de barras"
              />
              <Button
                type="button"
                variant={mode === "camera" ? "default" : "outline"}
                className="h-12"
                disabled={disabled}
                onClick={() => changeMode(mode === "camera" ? "gun" : "camera")}
                aria-label={mode === "camera" ? "Cerrar cámara" : "Escanear con la cámara"}
              >
                <Camera />
                {mode === "camera" ? "Cerrar" : "Escanear"}
              </Button>
            </div>
            {mode === "camera" && !disabled && (
              <CameraScanner
                onScan={handleScan}
                onClose={() => changeMode("gun")}
                onDenied={(message) => {
                  toast.error(message, { duration: 10_000 });
                  changeMode("gun");
                }}
              />
            )}
          </div>

          {line.kind === "bundle" && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="count-product">Producto sin código</Label>
              <Combobox
                id="count-product"
                value={null}
                onChange={(value) => {
                  if (value) void count(value, { delta: 1 });
                  refocus();
                }}
                disabled={disabled}
                placeholder="Busca y agrégalo al conteo"
                searchPlaceholder="Nombre, marca, modelo o código"
                emptyText="Ningún producto con eso"
                options={activeProducts.map((product) => ({
                  value: product.id,
                  label: productDisplayName(product),
                  description: product.serialized ? "Por unidad" : product.category,
                  keywords: product.barcodes,
                }))}
                create={
                  catalog.canEdit
                    ? { label: "Nuevo producto", onCreate: (name) => setQuickCreate({ name }) }
                    : undefined
                }
              />
            </div>
          )}

          {rows.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
              Todavía no cuentas nada en este lote.
            </p>
          ) : (
            <ul className="flex flex-col divide-y divide-border rounded-xl border border-border">
              {rows.map((row) => {
                const product = productsById[row.productId];
                const name = product ? productDisplayName(product) : "Producto";
                return (
                  <li key={row.productId} className="flex flex-col gap-2 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-col">
                        <span className="truncate text-sm font-medium text-foreground">{name}</span>
                        <span className="text-xs text-muted-foreground">
                          {product?.serialized ? "Por unidad" : "Por cantidad"} · Por revisar
                        </span>
                        <CountedByNote entries={row.countedBy} />
                      </div>
                      <div className="flex items-center gap-2">
                        <CountCell
                          value={row.pending}
                          label={name}
                          disabled={disabled}
                          onCommit={(change) => void count(row.productId, change)}
                        />
                        <Button
                          type="button"
                          size="sm"
                          disabled={disabled || row.pending === 0 || !product}
                          onClick={() => setClassifying(row.productId)}
                        >
                          <ClipboardCheck />
                          Clasificar
                        </Button>
                      </div>
                    </div>
                    {row.classified.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs text-muted-foreground">En inventario:</span>
                        {row.classified.map((entry) => (
                          <Badge key={entry.condition} variant="secondary" className="gap-1 pr-0.5">
                            <span className="font-mono">{entry.qty}</span>
                            {CONDITION_LABELS[entry.condition]}
                            {!disabled && entry.condition !== "in_repair" && (
                              <button
                                type="button"
                                className="rounded-sm p-0.5 text-muted-foreground hover:text-foreground"
                                aria-label={`Regresar ${CONDITION_LABELS[entry.condition]} a por revisar`}
                                onClick={() => {
                                  setUndoQty(String(entry.qty));
                                  setUndo({
                                    productId: row.productId,
                                    condition: entry.condition as ReceiveCondition,
                                    qty: entry.qty,
                                  });
                                }}
                              >
                                <Undo2 className="size-3" />
                              </button>
                            )}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {classifyingProduct && line && (
        <ClassifyDialog
          key={`${classifying}-${classifyingPending}`}
          workspaceId={workspaceId}
          orderId={order.id}
          lineId={line.lineId}
          product={classifyingProduct}
          pending={classifyingPending}
          house={house}
          open
          onOpenChange={(open) => {
            if (!open) {
              setClassifying(null);
              refocus();
            }
          }}
        />
      )}

      <Dialog open={undo !== null} onOpenChange={(open) => !open && setUndo(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Regresar a por revisar</DialogTitle>
            <DialogDescription>
              Salen del inventario y vuelven a contarse como por revisar. Sólo se puede con piezas
              que siguen en la bodega principal, sin vender ni asignar.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-1.5">
            <Label htmlFor="undo-qty">
              Piezas ({undo ? CONDITION_LABELS[undo.condition] : ""}, hasta {undo?.qty})
            </Label>
            <Input
              id="undo-qty"
              inputMode="numeric"
              className="w-24 font-mono"
              value={undoQty}
              onChange={(event) => setUndoQty(event.target.value.replace(/\D/g, ""))}
            />
          </DialogBody>
          <DialogFooter>
            <Button type="button" onClick={confirmUndo} disabled={busy > 0}>
              <Undo2 />
              Regresar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {quickCreate && (
        <ProductFormDialog
          workspaceId={workspaceId}
          mode={{
            kind: "create",
            barcodes: quickCreate.code ? [quickCreate.code] : [],
            name: quickCreate.name,
          }}
          canSetDirectPrice={catalog.canSetDirectPrice}
          suppliers={suppliers}
          categories={[]}
          open
          onOpenChange={(open) => {
            if (!open) {
              setQuickCreate(null);
              refocus();
            }
          }}
          onSaved={(productId) => {
            setQuickCreate(null);
            void count(productId, { delta: 1 });
            toast.message("Producto dado de alta y contado");
            refocus();
          }}
        />
      )}
    </div>
  );
}
