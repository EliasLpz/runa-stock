"use client";

import {
  Camera,
  EyeOff,
  Globe,
  Loader2,
  PackageOpen,
  Search,
  ShoppingCart,
  Truck,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  ConditionBadge,
  CONDITIONS,
  useStock,
  useStockAlertSettings,
  useUnitsAt,
} from "@/entities/inventory";
import { MAIN_LOCATION_ID, useActiveLocation } from "@/entities/location";
import { productDisplayName, useProducts, type Product } from "@/entities/product";
import {
  locationPriceFor,
  useLocationPrices,
  usePricingMap,
  useProductCostMap,
} from "@/entities/product-pricing";
import {
  useCurrentUserId,
  useCurrentWorkspaceId,
  useCurrentWorkspaceSlug,
  useSessionStore,
} from "@/entities/session";
import { lastReceivedPrices, receivedPriceFor, useTransfers } from "@/entities/transfer";
import {
  isOfferedIn,
  setStorefrontItems,
  STOREFRONT_CONDITIONS,
  useStorefront,
  type StorefrontCondition,
} from "@/entities/storefront";
import { LocationPriceEditor, LowStockMinimumEditor } from "@/features/inventory";
import {
  AddToCartDialog,
  useBulkAddToCart,
  useCanQuickSell,
  type AddToCartTarget,
} from "@/features/sales";
import { CameraScanner } from "@/features/scanner";
import { StoreItemSwitch } from "@/features/storefront";
import { formatCents } from "@/shared/lib/format";
import { matchesSearch } from "@/shared/lib/text";
import { Paginated } from "@/shared/ui/pagination-bar";
import { SelectionBar } from "@/shared/ui/selection-bar";
import { Button } from "@/shared/ui/button";
import { Checkbox } from "@/shared/ui/checkbox";
import { Input } from "@/shared/ui/input";
import { Skeleton } from "@/shared/ui/skeleton";
import {
  Table,
  TableActionsCell,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import { cn } from "@/shared/lib/utils";
import { TransferTable } from "./TransferTable";

function forStore(condition: string): StorefrontCondition | null {
  return (STOREFRONT_CONDITIONS as readonly string[]).includes(condition)
    ? (condition as StorefrontCondition)
    : null;
}

/**
 * Existencias de la ubicación activa (§9.2 `locationInventory`): lo que tiene por producto **y
 * calidad** (sexta tanda: una pieza con detalle no se vende al precio de la buena), su precio de
 * venta y si sale en su tienda en línea. Desde Ajustes 9 también la bodega principal: el catálogo
 * es sólo el diccionario, y lo que se vende (precio y "en línea") se decide aquí, por calidad, en
 * cada lugar. En un punto, además, lo que viene en camino y su historial de asignaciones.
 */
export function LocationInventoryPanel({ embedded = false }: { embedded?: boolean } = {}) {
  const workspaceId = useCurrentWorkspaceId();
  const slug = useCurrentWorkspaceSlug();
  const { locationId, name, role } = useActiveLocation();
  const uid = useCurrentUserId();
  const actorName = useSessionStore(
    (state) => state.user?.displayName ?? state.user?.email ?? null,
  );
  const canPrice = role === "admin" || role === "ventas";
  const atBranch = locationId !== null && locationId !== MAIN_LOCATION_ID;
  const atMain = locationId === MAIN_LOCATION_ID;
  const wid = locationId !== null ? workspaceId : null;
  const loc = locationId ?? MAIN_LOCATION_ID;
  const { products } = useProducts(wid);
  const { stock, isLoading, error } = useStock(wid, loc);
  const { units } = useUnitsAt(wid, loc);
  const { transfers } = useTransfers(atBranch ? wid : null, loc);
  const { prices } = useLocationPrices(wid, loc);
  const { storefront } = useStorefront(wid, loc);
  const { settings: alertSettings } = useStockAlertSettings(wid, loc);
  // En la principal: el preferente del catálogo es el respaldo si no hay público (Fase 27) y el
  // costo promedio la referencia (sólo su admin lo lee).
  const { pricing } = usePricingMap(atMain && canPrice ? wid : null);
  const { costs } = useProductCostMap(atMain && role === "admin" ? wid : null);
  const showCost = atBranch || role === "admin";
  const [search, setSearch] = useState("");
  const [cameraOpen, setCameraOpen] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [bulkBusy, setBulkBusy] = useState<boolean | null>(null);
  // Armar la venta desde aquí (4-dic-2026, pedido de Charly): cada ubicación vende lo suyo.
  const canQuickSell = useCanQuickSell();
  const [cartTarget, setCartTarget] = useState<AddToCartTarget | null>(null);

  const productsById = useMemo(
    () =>
      Object.fromEntries(products.map((product) => [product.id, product])) as Record<
        string,
        Product | undefined
      >,
    [products],
  );

  const incoming = transfers.filter((transfer) => transfer.status === "sent");
  const history = transfers.filter((transfer) => transfer.status !== "draft");
  const rows = stock
    .filter((entry) => entry.qty > 0)
    .filter((entry) => {
      if (!search.trim()) return true;
      const product = productsById[entry.productId];
      const serials = units
        .filter((unit) => unit.productId === entry.productId)
        .map((u) => u.serial);
      return matchesSearch(search, [
        product?.name,
        product?.model,
        ...(product?.barcodes ?? []),
        ...serials,
      ]);
    })
    .sort(
      (a, b) =>
        (productsById[a.productId]?.name ?? "").localeCompare(
          productsById[b.productId]?.name ?? "",
          "es",
        ) || CONDITIONS.indexOf(a.condition) - CONDITIONS.indexOf(b.condition),
    );
  const totalPieces = rows.reduce((sum, entry) => sum + entry.qty, 0);
  // El mínimo de existencia va en el renglón nuevo del producto si lo hay; si no, en el bueno.
  const withNew = new Set(
    rows.filter((entry) => entry.condition === "new").map((entry) => entry.productId),
  );
  const paid = lastReceivedPrices(transfers);
  const costOf = (productId: string, condition: (typeof rows)[number]["condition"]) =>
    atMain ? (costs[productId] ?? null) : receivedPriceFor(paid, productId, condition);
  // Lo seleccionable: lo que puede salir en la tienda (lo que está en reparación no).
  const selectable = rows.filter((entry) => forStore(entry.condition) !== null);
  const selectedRows = selectable.filter((entry) => selected.has(entry.id));
  const allSelected = selectable.length > 0 && selectedRows.length === selectable.length;
  // Varios al carrito (1.9.6): lo marcado ya es de esta ubicación y no está en reparación.
  const bulkCart = useBulkAddToCart(canQuickSell && selectedRows.length > 0);

  function addSelectedToCart() {
    const added = bulkCart.add(
      selectedRows.map((entry) => ({ productId: entry.productId, condition: entry.condition })),
    );
    if (added > 0) setSelected(new Set());
  }

  function toggle(id: string, checked: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  /** "En línea" en lote: una llamada por calidad, para no ir fila por fila con mil productos. */
  async function setOnline(entries: typeof rows, published: boolean) {
    setBulkBusy(published);
    try {
      const byCondition = new Map<StorefrontCondition, string[]>();
      for (const entry of entries) {
        const condition = forStore(entry.condition);
        if (!condition) continue;
        byCondition.set(condition, [...(byCondition.get(condition) ?? []), entry.productId]);
      }
      for (const [condition, productIds] of byCondition) {
        for (let start = 0; start < productIds.length; start += 500) {
          await setStorefrontItems(
            workspaceId,
            loc,
            productIds.slice(start, start + 500),
            published,
            condition,
          );
        }
      }
      toast.success(
        published
          ? `${entries.length} en tu tienda en línea`
          : `${entries.length} ocultos de tu tienda en línea`,
      );
      setSelected(new Set());
    } catch {
      toast.error("No se pudo cambiar la tienda en línea");
    } finally {
      setBulkBusy(null);
    }
  }
  return (
    <div className="flex w-full flex-col gap-6">
      {/* Dentro de Existencias de la principal (D-28.5) el título lo pone la pantalla. */}
      {!embedded && (
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Existencias</h1>
          <p className="text-sm text-muted-foreground">
            Lo que hay en <span className="text-foreground">{name ?? "este punto"}</span>, por
            calidad, con su precio.
          </p>
        </div>
      )}

      {atBranch && incoming.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="flex items-center gap-2 text-sm font-medium text-foreground">
            <Truck className="size-4" aria-hidden />
            Por recibir
          </h2>
          {incoming.map((transfer) => (
            <div
              key={transfer.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-3"
            >
              <div className="flex flex-col">
                <span className="font-mono font-medium text-foreground">{transfer.folio}</span>
                <span className="text-xs text-muted-foreground">
                  <span className="font-mono">
                    {transfer.lines.reduce((sum, line) => sum + line.qty, 0)}
                  </span>{" "}
                  pieza(s) en camino
                </span>
              </div>
              <Button asChild size="sm">
                <Link href={`/${slug}/existencias/asignaciones/${transfer.id}`}>
                  Revisar y recibir
                </Link>
              </Button>
            </div>
          ))}
        </section>
      )}

      <Tabs defaultValue="stock">
        {/* Con una sola pestaña (la principal no recibe envíos) la barra sobra. */}
        <TabsList className={cn(!atBranch && "hidden")}>
          <TabsTrigger value="stock">
            Piezas <span className="ml-1 font-mono text-muted-foreground">{totalPieces}</span>
          </TabsTrigger>
          {atBranch && <TabsTrigger value="transfers">Asignaciones</TabsTrigger>}
        </TabsList>

        <TabsContent value="stock" className="flex flex-col gap-3">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar producto, código o serie"
                className="pl-9"
                aria-label="Buscar"
              />
            </div>
            <Button
              type="button"
              variant={cameraOpen ? "default" : "outline"}
              onClick={() => setCameraOpen((open) => !open)}
              aria-label={cameraOpen ? "Cerrar cámara" : "Buscar con la cámara"}
            >
              <Camera />
              {cameraOpen ? "Cerrar" : "Escanear"}
            </Button>
          </div>
          {cameraOpen && (
            <CameraScanner
              onScan={(code) => {
                setCameraOpen(false);
                setSearch(code);
              }}
              onClose={() => setCameraOpen(false)}
              onDenied={(message) => {
                setCameraOpen(false);
                toast.error(message, { duration: 10_000 });
              }}
            />
          )}
          {error && (
            <p className="text-sm text-destructive">No se pudieron cargar las existencias.</p>
          )}
          {isLoading && <Skeleton className="h-40 w-full" />}
          {!isLoading && rows.length === 0 && (
            <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border p-10 text-center">
              <PackageOpen className="size-6 text-muted-foreground" aria-hidden />
              <p className="text-sm text-muted-foreground">
                {stock.some((entry) => entry.qty > 0)
                  ? "Nada coincide con la búsqueda."
                  : "Todavía no hay piezas: llegan al recibir una asignación."}
              </p>
            </div>
          )}
          {rows.length > 0 && (
            <>
              <Paginated items={rows} resetKey={search}>
                {(page) => (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        {canPrice && (
                          <TableHead className="w-0">
                            <Checkbox
                              checked={
                                allSelected
                                  ? true
                                  : selectedRows.length > 0
                                    ? "indeterminate"
                                    : false
                              }
                              onCheckedChange={(checked) =>
                                setSelected(
                                  checked === true
                                    ? new Set(selectable.map((entry) => entry.id))
                                    : new Set(),
                                )
                              }
                              aria-label="Seleccionar todo lo de la lista"
                            />
                          </TableHead>
                        )}
                        <TableHead>Producto</TableHead>
                        <TableHead className="text-right">Piezas</TableHead>
                        {showCost && (
                          <TableHead className="text-right">
                            {atMain ? "Costo" : "Te costó"}
                          </TableHead>
                        )}
                        <TableHead className="text-right">Público</TableHead>
                        <TableHead className="text-right">Tu precio</TableHead>
                        <TableHead>En línea</TableHead>
                        {canQuickSell && <TableHead className="w-0" />}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {page.map((entry) => {
                        const product = productsById[entry.productId];
                        const productName = product ? productDisplayName(product) : "Producto";
                        const serials = units
                          .filter(
                            (unit) =>
                              unit.productId === entry.productId &&
                              unit.condition === entry.condition,
                          )
                          .map((unit) => unit.serial);
                        const own = locationPriceFor(prices, entry.productId, entry.condition);
                        const goodOwn = locationPriceFor(prices, entry.productId);
                        const publicCents = product?.publicPriceCents ?? null;
                        const direct = atMain
                          ? (pricing[entry.productId]?.directPriceCents ?? null)
                          : null;
                        const isGood = entry.condition === "good";
                        // Sin precio propio, una calidad distinta de la buena sale al de la buena;
                        // la buena, al público (en la principal, sin público, al preferente).
                        const base = publicCents ?? direct;
                        const fallback = isGood ? base : (goodOwn ?? base);
                        const paidCents = costOf(entry.productId, entry.condition);
                        const storeCondition = forStore(entry.condition);
                        return (
                          <TableRow
                            key={entry.id}
                            data-condition={entry.condition}
                            data-state={selected.has(entry.id) ? "selected" : undefined}
                          >
                            {canPrice && (
                              <TableCell className="w-0">
                                {storeCondition && (
                                  <Checkbox
                                    checked={selected.has(entry.id)}
                                    onCheckedChange={(checked) =>
                                      toggle(entry.id, checked === true)
                                    }
                                    aria-label={`Seleccionar ${productName}`}
                                  />
                                )}
                              </TableCell>
                            )}
                            <TableCell>
                              <div className="flex min-w-0 flex-col items-start gap-1">
                                <span className="font-medium text-foreground">{productName}</span>
                                <ConditionBadge condition={entry.condition} />
                                {serials.length > 0 && (
                                  <span className="max-w-full truncate font-mono text-xs text-muted-foreground">
                                    {serials.join(", ")}
                                  </span>
                                )}
                              </div>
                            </TableCell>
                            <TableCell label="Piezas" className="text-right">
                              <div className="flex flex-col items-end gap-0.5">
                                <span className="font-mono">{entry.qty}</span>
                                {/* El mínimo es del producto (Fase 24): va en su renglón nuevo o bueno. */}
                                {entry.condition ===
                                  (withNew.has(entry.productId) ? "new" : "good") && (
                                  <LowStockMinimumEditor
                                    workspaceId={workspaceId}
                                    locationId={loc}
                                    productId={entry.productId}
                                    productName={productName}
                                    min={alertSettings.minimums[entry.productId]}
                                    canEdit={canPrice}
                                  />
                                )}
                              </div>
                            </TableCell>
                            {showCost && (
                              <TableCell
                                label={atMain ? "Costo" : "Te costó"}
                                className="text-right font-mono"
                              >
                                {paidCents !== null ? formatCents(paidCents) : "—"}
                              </TableCell>
                            )}
                            <TableCell label="Público" className="text-right font-mono">
                              {publicCents != null ? formatCents(publicCents) : "—"}
                            </TableCell>
                            <TableCell label="Tu precio" className="text-right">
                              <LocationPriceEditor
                                key={`${entry.id}-${own ?? "fallback"}`}
                                workspaceId={workspaceId}
                                locationId={loc}
                                productId={entry.productId}
                                productName={productName}
                                condition={entry.condition}
                                priceCents={own}
                                fallbackCents={fallback}
                                fallbackLabel={
                                  !isGood && goodOwn !== null
                                    ? "el precio de la buena"
                                    : publicCents === null && direct !== null
                                      ? "el precio preferente del catálogo"
                                      : "el precio público"
                                }
                                paidCents={paidCents}
                                qty={entry.qty}
                                canEdit={canPrice && entry.condition !== "in_repair"}
                                actorUid={uid}
                                actorName={actorName}
                              />
                            </TableCell>
                            <TableCell label="En línea">
                              {/* Cada calidad es su artículo en la tienda (Ajustes 9). */}
                              {storeCondition === null ? (
                                <span className="text-xs text-muted-foreground">No se vende</span>
                              ) : (
                                <div className="flex flex-col items-start gap-1">
                                  <StoreItemSwitch
                                    workspaceId={workspaceId}
                                    locationId={loc}
                                    productId={entry.productId}
                                    productName={productName}
                                    condition={storeCondition}
                                    published={isOfferedIn(
                                      storefront,
                                      entry.productId,
                                      product,
                                      loc,
                                      storeCondition,
                                    )}
                                    canEdit={canPrice}
                                  />
                                </div>
                              )}
                            </TableCell>
                            {canQuickSell && (
                              <TableActionsCell>
                                {entry.condition !== "in_repair" && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() =>
                                      setCartTarget({
                                        productId: entry.productId,
                                        condition: entry.condition,
                                      })
                                    }
                                  >
                                    <ShoppingCart />
                                    Al carrito
                                  </Button>
                                )}
                              </TableActionsCell>
                            )}
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                )}
              </Paginated>
              {canPrice && (
                <SelectionBar
                  count={selectedRows.length}
                  summary={
                    <>
                      <span className="font-mono">{selectedRows.length}</span>{" "}
                      {selectedRows.length === 1 ? "marcado" : "marcados"}
                    </>
                  }
                  onClear={() => setSelected(new Set())}
                >
                  {canQuickSell && (
                    <Button disabled={!bulkCart.ready} onClick={addSelectedToCart}>
                      {bulkCart.ready ? <ShoppingCart /> : <Loader2 className="animate-spin" />}
                      Al carrito
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    disabled={bulkBusy !== null}
                    onClick={() => void setOnline(selectedRows, true)}
                  >
                    {bulkBusy === true ? <Loader2 className="animate-spin" /> : <Globe />}
                    En línea
                  </Button>
                  <Button
                    variant="outline"
                    disabled={bulkBusy !== null}
                    onClick={() => void setOnline(selectedRows, false)}
                  >
                    {bulkBusy === false ? <Loader2 className="animate-spin" /> : <EyeOff />}
                    Ocultar
                  </Button>
                </SelectionBar>
              )}
              <p className="text-xs text-muted-foreground">
                {canQuickSell &&
                  "Con «Al carrito» (o marcando varios) vas armando la venta rápida y escoges qué precio darle. "}
                Cada calidad tiene su precio: es el que sale por defecto al vender y en tu tienda en
                línea, donde cada calidad es un artículo aparte. Sin precio, una pieza buena sale{" "}
                {atMain ? "al público (o, sin él, al preferente del catálogo)" : "al público"} y las
                demás al de la buena. Con «En línea» decides qué sale en tu tienda; sin tocarlo,
                sale lo de las calidades que tu tienda ofrece (Ajustes → Tienda en línea).{" "}
                {atMain
                  ? "La ganancia se calcula contra el costo promedio."
                  : "La ganancia se calcula contra lo que pagaste en tu última asignación de esa calidad."}
              </p>
            </>
          )}
        </TabsContent>

        <TabsContent value="transfers">
          {history.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">
              Todavía no te asignan nada.
            </p>
          ) : (
            <TransferTable
              transfers={history}
              showBranch={false}
              hrefOf={(transfer) => `/${slug}/existencias/asignaciones/${transfer.id}`}
            />
          )}
        </TabsContent>
      </Tabs>
      <AddToCartDialog target={cartTarget} onClose={() => setCartTarget(null)} />
    </div>
  );
}
