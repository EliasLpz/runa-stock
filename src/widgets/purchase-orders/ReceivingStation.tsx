"use client";

import { ArrowLeft, Boxes, Camera, CheckCircle2, Loader2, Package, WifiOff } from "lucide-react";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { CONDITION_LABELS, ConditionPicker, type ReceiveCondition } from "@/entities/inventory";
import { productDisplayName, useProducts, type Product } from "@/entities/product";
import { usePurchaseOrder, type PurchaseOrder } from "@/entities/purchase-order";
import { useCurrentWorkspaceId, useCurrentWorkspaceSlug } from "@/entities/session";
import { useSuppliers } from "@/entities/supplier";
import { useCatalogAccess, usePurchaseAccess } from "@/entities/team";
import { ProductFormDialog } from "@/features/products";
import { receivePiece } from "@/features/receiving";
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
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Combobox } from "@/shared/ui/combobox";
import { Skeleton } from "@/shared/ui/skeleton";

type LogEntry = { id: number; text: string };

function lineTitle(
  line: PurchaseOrder["lines"][number],
  productsById: Record<string, Product>,
): string {
  const product = line.productId ? productsById[line.productId] : undefined;
  return product ? productDisplayName(product) : line.label;
}

/**
 * Recepción con escaneo continuo (D-4.5), pensada para una mano en el teléfono y para escritorio.
 * Pistola por defecto; "Usar cámara" se recuerda por dispositivo. En un lote surtido cada código
 * agrega una pieza; si el código no existe se da de alta el producto con el código precargado. Un
 * producto por unidad pide su serie (que también se puede escanear). Sin conexión no se recibe
 * (D-4).
 */
export function ReceivingStation({ orderId }: { orderId: string }) {
  const workspaceId = useCurrentWorkspaceId();
  const slug = useCurrentWorkspaceSlug();
  const access = usePurchaseAccess();
  const catalog = useCatalogAccess();
  const { isOffline } = useNetworkStatus();
  const { order, isLoading } = usePurchaseOrder(workspaceId, orderId, access.seesCosts);
  const { products } = useProducts(workspaceId);
  const { suppliers } = useSuppliers(catalog.canSeeSuppliers ? workspaceId : null);
  const productsById = useMemo(
    () => Object.fromEntries(products.map((product) => [product.id, product])),
    [products],
  );

  const [selectedLineId, setSelectedLineId] = useState<string | null>(null);
  const [condition, setCondition] = useState<ReceiveCondition>("good");
  const [qty, setQty] = useState("1");
  const [pendingProductId, setPendingProductId] = useState<string | null>(null);
  /** Alta rápida: por un código que no existe o por un nombre buscado en "Pieza sin código". */
  const [quickCreate, setQuickCreate] = useState<{ code?: string; name?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [mode, setMode] = useState<ScannerMode>(() =>
    typeof window === "undefined" ? "gun" : readScannerMode(),
  );
  const scannerRef = useRef<HTMLInputElement>(null);

  if (isLoading) return <Skeleton className="mx-auto h-96 w-full max-w-3xl" />;
  if (!order) {
    return (
      <p className="mx-auto max-w-md text-center text-sm text-muted-foreground">
        Esta orden no existe o no tienes acceso.
      </p>
    );
  }

  const line =
    order.lines.find((candidate) => candidate.lineId === selectedLineId) ??
    order.lines.find(
      (candidate) =>
        candidate.kind === "bundle" ||
        candidate.qty === null ||
        candidate.receivedQty < candidate.qty,
    ) ??
    order.lines[0];
  const lineProduct = line?.productId ? productsById[line.productId] : undefined;
  const pendingProduct =
    line?.kind === "item"
      ? lineProduct
      : pendingProductId
        ? productsById[pendingProductId]
        : undefined;
  const awaitingSerial = pendingProduct?.serialized === true;
  const closed = order.status === "closed";
  const disabled = closed || isOffline || busy || !access.canReceive;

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

  async function receive(product: Product, serial: string | null) {
    if (!line || !order) return;
    const pieces = product.serialized ? 1 : Math.max(1, Number.parseInt(qty, 10) || 1);
    setBusy(true);
    try {
      const result = await receivePiece({
        workspaceId,
        orderId: order.id,
        lineId: line.lineId,
        productId: product.id,
        condition,
        qty: pieces,
        serial,
      });
      const text = `${productDisplayName(product)}${pieces > 1 ? ` × ${pieces}` : ""}${
        serial ? ` · ${serial}` : ""
      } · ${CONDITION_LABELS[condition]}`;
      setLog((current) => [{ id: Date.now(), text }, ...current].slice(0, 12));
      result.warnings.forEach((warning) => toast.warning(warning));
      if (line.kind === "bundle") setPendingProductId(null);
      setQty("1");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo recibir la pieza");
    } finally {
      setBusy(false);
      refocus();
    }
  }

  function handleScan(code: string) {
    if (!line || disabled) return;
    if (awaitingSerial && pendingProduct) {
      // Escanear el código del producto otra vez no es una serie: se ignora.
      if (pendingProduct.barcodes.includes(code)) {
        toast.message("Ahora escanea el número de serie de la pieza");
        return;
      }
      void receive(pendingProduct, code);
      return;
    }
    const match = products.find((product) => product.barcodes.includes(code));
    if (line.kind === "item") {
      if (!lineProduct) return;
      if (match && match.id !== lineProduct.id) {
        toast.error(`Ese código es de “${match.name}”, no de esta línea`);
        refocus();
        return;
      }
      void receive(lineProduct, null);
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
    if (match.serialized) {
      setPendingProductId(match.id);
      refocus();
      return;
    }
    void receive(match, null);
  }

  const activeProducts = products.filter((product) => !product.archivedAt);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 pb-8">
      <div className="flex items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link href={`/${slug}/compras/${order.id}`}>
            <ArrowLeft />
            <span className="font-mono">{order.folio}</span>
          </Link>
        </Button>
        <Button
          type="button"
          size="sm"
          variant={mode === "camera" ? "default" : "outline"}
          onClick={() => changeMode(mode === "camera" ? "gun" : "camera")}
        >
          <Camera />
          {mode === "camera" ? "Usar pistola" : "Usar cámara"}
        </Button>
      </div>

      {closed && (
        <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">
          La orden está cerrada: ya no se reciben piezas.
        </p>
      )}
      {isOffline && (
        <p className="flex items-center gap-2 rounded-lg bg-muted p-3 text-sm text-foreground">
          <WifiOff className="size-4" aria-hidden />
          Sin conexión: la recepción se pausa hasta que vuelva el internet.
        </p>
      )}

      <div role="tablist" aria-label="Líneas" className="flex gap-2 overflow-x-auto pb-1">
        {order.lines.map((candidate) => {
          const selected = candidate.lineId === line?.lineId;
          return (
            <button
              key={candidate.lineId}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => {
                setSelectedLineId(candidate.lineId);
                setPendingProductId(null);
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
                {candidate.kind === "bundle" ? "Lote" : "Piezas"}
              </span>
              <span className="truncate text-sm font-medium text-foreground">
                {lineTitle(candidate, productsById)}
              </span>
              <span className="font-mono text-lg text-foreground">
                {candidate.receivedQty}
                {candidate.qty !== null && (
                  <span className="text-sm text-muted-foreground"> / {candidate.qty}</span>
                )}
              </span>
            </button>
          );
        })}
      </div>

      {line && (
        <div className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-4">
          {mode === "camera" && !disabled && (
            <CameraScanner
              onScan={handleScan}
              onClose={() => changeMode("gun")}
              onDenied={(message) => {
                toast.error(message);
                changeMode("gun");
              }}
            />
          )}
          <ScannerInput
            ref={scannerRef}
            onScan={handleScan}
            disabled={disabled}
            placeholder={
              awaitingSerial
                ? `Número de serie de ${pendingProduct?.name ?? "la pieza"}`
                : line.kind === "bundle"
                  ? "Escanea el código de la pieza"
                  : "Escanea el código (o la serie)"
            }
            aria-label={awaitingSerial ? "Número de serie" : "Código de barras"}
          />

          {line.kind === "bundle" && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="receive-product">Pieza sin código</Label>
              <Combobox
                id="receive-product"
                value={pendingProductId}
                onChange={(value) => {
                  setPendingProductId(value);
                  refocus();
                }}
                disabled={disabled}
                placeholder="Elige el producto del catálogo"
                searchPlaceholder="Nombre, marca o modelo"
                emptyText="Ningún producto con eso"
                options={activeProducts.map((product) => ({
                  value: product.id,
                  label: productDisplayName(product),
                  description: product.category,
                }))}
                create={
                  catalog.canEdit
                    ? { label: "Nuevo producto", onCreate: (name) => setQuickCreate({ name }) }
                    : undefined
                }
              />
            </div>
          )}

          <ConditionPicker
            value={condition}
            onChange={(next) => {
              setCondition(next);
              refocus();
            }}
          />

          {pendingProduct && !pendingProduct.serialized && (
            <div className="flex items-end gap-3">
              <div className="flex w-28 flex-col gap-1.5">
                <Label htmlFor="receive-qty">Piezas</Label>
                <Input
                  id="receive-qty"
                  inputMode="numeric"
                  className="h-12 font-mono text-base"
                  value={qty}
                  onChange={(event) => setQty(event.target.value.replace(/\D/g, ""))}
                />
              </div>
              <Button
                type="button"
                size="lg"
                className="h-12 flex-1"
                disabled={disabled}
                onClick={() => void receive(pendingProduct, null)}
              >
                {busy ? <Loader2 className="animate-spin" /> : <CheckCircle2 />}
                Recibir {productDisplayName(pendingProduct)}
              </Button>
            </div>
          )}
          {awaitingSerial && (
            <p className="text-sm text-muted-foreground">
              {pendingProduct?.name} se rastrea por unidad: escanea o escribe su serie y Enter.
            </p>
          )}
        </div>
      )}

      {log.length > 0 && (
        <div className="flex flex-col gap-2">
          <h2 className="text-sm font-medium text-foreground">Recibido en esta sesión</h2>
          <ul className="flex flex-col gap-1">
            {log.map((entry) => (
              <li
                key={entry.id}
                className="flex items-center gap-2 rounded-lg bg-muted px-3 py-2 text-sm text-foreground"
              >
                <CheckCircle2 className="size-4 shrink-0 text-primary-text" aria-hidden />
                <span className="truncate">{entry.text}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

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
            setPendingProductId(productId);
            toast.message("Producto dado de alta: elige condición y recibe");
            refocus();
          }}
        />
      )}
    </div>
  );
}
