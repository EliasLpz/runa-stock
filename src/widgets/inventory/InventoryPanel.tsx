"use client";

import {
  Camera,
  Info,
  ListChecks,
  Loader2,
  PackagePlus,
  Search,
  Send,
  ShoppingCart,
  Warehouse,
  Wrench,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  CONDITION_LABELS,
  CONDITIONS,
  isRepairLocation,
  isStockLocation,
  type Condition,
  type StockEntry,
  ConditionBadge,
} from "@/entities/inventory";
import { MAIN_LOCATION_ID } from "@/entities/location";
import { newProductFromQuery, normalizeBarcode, productDisplayName } from "@/entities/product";
import { usePricingMap, useProductCostMap } from "@/entities/product-pricing";
import { useCurrentWorkspaceSlug } from "@/entities/session";
import { useCatalogAccess, useSaleAccess, useTransferAccess } from "@/entities/team";
import {
  ReclassifyDialog,
  SendToRepairDialog,
  WriteOffDialog,
  type PieceSelection,
} from "@/features/inventory";
import {
  CameraScanner,
  readScannerMode,
  ScannerInput,
  writeScannerMode,
  type ScannerMode,
} from "@/features/scanner";
import { ProductFormDialog } from "@/features/products";
import {
  AddToCartDialog,
  useBulkAddToCart,
  useCanQuickSell,
  type AddToCartTarget,
} from "@/features/sales";
import { InventoryEntryDialog, type CreatedProduct } from "@/features/receiving";
import { PendingReviewBanner } from "./PendingReviewBanner";
import { buildDraftLines, TransferDialog, type DraftLine } from "@/features/transfers";
import { usePagination } from "@/shared/hooks/usePagination";
import { matchesSearch } from "@/shared/lib/text";

import { Button } from "@/shared/ui/button";
import { Checkbox } from "@/shared/ui/checkbox";
import { FilterSelect, FILTER_ALL } from "@/shared/ui/filter-select";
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
import { PaginationBar } from "@/shared/ui/pagination-bar";
import { SelectionBar } from "@/shared/ui/selection-bar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import { useUrlAction } from "@/shared/hooks/useUrlAction";
import { cn } from "@/shared/lib/utils";
import type { ActionRequest, PieceAction } from "./actions";
import { PieceActionsMenu } from "./PieceActionsMenu";
import { ProductInventorySheet } from "./ProductInventorySheet";
import { useInventoryData } from "./useInventoryData";

const ALL = FILTER_ALL;

/**
 * Inventario global (D-5.1): matriz producto × ubicación × condición de toda la bodega, con
 * filtros, escáner (código → producto, serie → su ficha) y selección múltiple (base de la Fase 6).
 */
export function InventoryPanel({ embedded = false }: { embedded?: boolean } = {}) {
  const slug = useCurrentWorkspaceSlug();
  // "Meter mercancía" desde Inicio o "Ir a…" (Fase 28): `?accion=entrada` abre la entrada.
  const entryAction = useUrlAction("entrada");
  const router = useRouter();
  const data = useInventoryData();
  const { access, productsById, isLoading, error } = data;
  const transferAccess = useTransferAccess();
  // Preferente y mayoreo: los lee admin y ventas de la principal (canPriceCatalog), los mismos que
  // asignan; también salen en el detalle del producto (4-dic-2026).
  const { pricing } = usePricingMap(transferAccess.canAssign ? data.workspaceId : null);
  const [assignSeeds, setAssignSeeds] = useState<DraftLine[] | null>(null);
  // Armar la venta rápida desde aquí (4-dic-2026, pedido de Charly). Cada ubicación vende lo
  // suyo: sólo lo de la ubicación activa va al carrito.
  const saleAccess = useSaleAccess();
  const saleLocationId = saleAccess.locationId;
  const saleLocationName = saleAccess.locationName;
  const canQuickSell = useCanQuickSell();
  const [cartTarget, setCartTarget] = useState<AddToCartTarget | null>(null);
  const sellsHere = (entry: { locationId: string; condition: string }) =>
    canQuickSell && entry.locationId === saleLocationId && entry.condition !== "in_repair";
  const [search, setSearch] = useState("");
  // Se entra viendo la bodega principal (séptima tanda): es lo que se trabaja casi siempre;
  // "Ubicación: todas" sigue a un clic.
  const [location, setLocation] = useState<string>(MAIN_LOCATION_ID);
  const [condition, setCondition] = useState(ALL);
  const [supplierId, setSupplierId] = useState(ALL);
  const [category, setCategory] = useState(ALL);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [sheetProductId, setSheetProductId] = useState<string | null>(null);
  const [request, setRequest] = useState<ActionRequest | null>(null);
  const catalog = useCatalogAccess();
  const { costs } = useProductCostMap(access.seesCosts ? data.workspaceId : null);
  // Alta de producto desde la entrada de inventario (Ajustes 4).
  const [quickCreate, setQuickCreate] = useState<{
    name: string;
    onCreated: (productId: string, saved: CreatedProduct) => void;
  } | null>(null);
  const [requestKey, setRequestKey] = useState(0);
  const [mode, setMode] = useState<ScannerMode>(() =>
    typeof window === "undefined" ? "gun" : readScannerMode(),
  );

  const locations = useMemo(() => {
    const ids = [...new Set(data.stock.filter((entry) => entry.qty > 0).map((e) => e.locationId))];
    return ids
      .map((id) => ({ value: id, label: data.locationLabel(id) }))
      .sort((a, b) =>
        a.value === MAIN_LOCATION_ID
          ? -1
          : b.value === MAIN_LOCATION_ID
            ? 1
            : a.label.localeCompare(b.label, "es"),
      );
  }, [data]);

  const rows = useMemo(() => {
    return data.stock
      .filter((entry) => entry.qty > 0)
      .filter((entry) => location === ALL || entry.locationId === location)
      .filter((entry) => condition === ALL || entry.condition === condition)
      .filter((entry) => {
        const product = productsById[entry.productId];
        if (supplierId !== ALL && product?.supplierId !== supplierId) return false;
        if (category !== ALL && product?.category !== category) return false;
        if (!search.trim()) return true;
        return product
          ? matchesSearch(search, [product.name, product.brand, product.model, ...product.barcodes])
          : false;
      })
      .sort((a, b) => {
        const nameA = productsById[a.productId]?.name ?? "";
        const nameB = productsById[b.productId]?.name ?? "";
        return (
          nameA.localeCompare(nameB, "es") ||
          a.locationId.localeCompare(b.locationId) ||
          CONDITIONS.indexOf(a.condition) - CONDITIONS.indexOf(b.condition)
        );
      });
  }, [data.stock, productsById, location, condition, supplierId, category, search]);
  const filterKey = [location, condition, supplierId, category, search].join("|");
  const rowPages = usePagination(rows, undefined, filterKey);

  const units = useMemo(
    () =>
      data.units
        .filter((unit) => location === ALL || unit.locationId === location)
        .filter((unit) => condition === ALL || unit.condition === condition)
        .filter((unit) => {
          const product = productsById[unit.productId];
          if (supplierId !== ALL && product?.supplierId !== supplierId) return false;
          if (category !== ALL && product?.category !== category) return false;
          return (
            !search.trim() || matchesSearch(search, [unit.serial, product?.name, product?.model])
          );
        })
        .sort((a, b) => a.serial.localeCompare(b.serial)),
    [data.units, productsById, location, condition, supplierId, category, search],
  );
  const unitPages = usePagination(units, undefined, filterKey);

  const selectedRows = rows.filter((row) => selected.has(row.id));
  const selectedPieces = selectedRows.reduce((sum, row) => sum + row.qty, 0);
  // Se asigna desde la principal (D-6.6) y nada de lo que está en reparación.
  const assignable = selectedRows.filter(
    (row) => row.locationId === MAIN_LOCATION_ID && row.condition !== "in_repair",
  );
  const assignablePieces = assignable.reduce((sum, row) => sum + row.qty, 0);
  // Varios al carrito (1.9.6): sólo lo de la ubicación activa y fuera de reparación.
  const cartable = selectedRows.filter(sellsHere);
  const bulkCart = useBulkAddToCart(canQuickSell && cartable.length > 0);
  const notes = [
    canQuickSell && cartable.length < selectedRows.length
      ? `${selectedRows.length - cartable.length} no van al carrito: sólo lo de ${saleLocationName} y no en reparación.`
      : null,
    transferAccess.canAssign && assignable.length < selectedRows.length
      ? `${selectedRows.length - assignable.length} no se asignan: sólo sale lo de la principal y no en reparación.`
      : null,
  ].filter(Boolean);
  const selectionNote = notes.length > 0 ? notes.join(" ") : undefined;

  function addSelectedToCart() {
    const added = bulkCart.add(
      cartable.map((row) => ({ productId: row.productId, condition: row.condition })),
    );
    if (added > 0) setSelected(new Set());
  }

  function openAssign() {
    setRequestKey((key) => key + 1);
    setAssignSeeds(
      buildDraftLines(
        assignable.map((row) => ({ productId: row.productId, condition: row.condition })),
        {
          productsById: Object.fromEntries(
            Object.entries(productsById).map(([id, product]) => [
              id,
              product && { name: productDisplayName(product), serialized: product.serialized },
            ]),
          ),
          stock: data.stock,
          units: data.units,
        },
      ),
    );
  }

  function toggle(id: string, checked: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function openAction(action: PieceAction, selection: PieceSelection) {
    setRequestKey((key) => key + 1);
    setRequest({ action, selection });
  }

  function quantitySelection(entry: StockEntry): PieceSelection {
    const product = productsById[entry.productId];
    return {
      kind: "quantity",
      productId: entry.productId,
      productName: product ? productDisplayName(product) : "Producto",
      condition: entry.condition,
      locationId: entry.locationId,
      available: entry.qty,
    };
  }

  function handleScan(raw: string) {
    const code = normalizeBarcode(raw) ?? raw.trim();
    const product = data.products.find((candidate) => candidate.barcodes.includes(code));
    if (product) {
      setSearch(product.name);
      setSheetProductId(product.id);
      return;
    }
    const unit = data.units.find((candidate) => candidate.serial === code);
    if (unit) {
      router.push(`/${slug}/inventario/unidades/${unit.id}`);
      return;
    }
    toast.error(`No encontré nada con “${code}”`);
  }

  function changeMode(next: ScannerMode) {
    setMode(next);
    writeScannerMode(next);
  }

  if (!access.canView) {
    return (
      <p className="mx-auto max-w-md text-center text-sm text-muted-foreground">
        El inventario global es de la bodega principal.
      </p>
    );
  }

  const closeRequest = () => setRequest(null);
  // Entrada directa (Ajustes 2): lo que ya está en la bodega, sin orden de compra. Sólo el admin
  // de la principal, como la ruta (lleva costo).
  const entryProducts = Object.values(productsById).filter((p) => p !== undefined);
  const entryButton = access.seesCosts ? (
    <InventoryEntryDialog
      workspaceId={data.workspaceId}
      products={entryProducts}
      avgCostCents={costs}
      onCreateProduct={
        catalog.canEdit ? (name, onCreated) => setQuickCreate({ name, onCreated }) : undefined
      }
      open={entryAction.requested}
      onOpenChange={(next) => {
        if (!next && entryAction.requested) entryAction.clear();
      }}
      trigger={
        <Button>
          <PackagePlus />
          Meter mercancía
        </Button>
      }
    />
  ) : null;
  const forAction = (action: PieceAction) =>
    request?.action === action ? request.selection : null;

  return (
    <div className="flex w-full flex-col gap-6">
      <div
        className={cn(
          "flex flex-wrap items-end justify-between gap-3",
          // Dentro de Existencias (D-28.5) el título lo pone la pantalla: sólo quedan las acciones.
          embedded && "justify-end",
        )}
      >
        {!embedded && (
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">Inventario</h1>
            <p className="text-sm text-muted-foreground">
              Todo lo que hay, dónde está y en qué estado.
            </p>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {access.canMove && (
            <Button asChild variant="outline">
              <Link href={`/${slug}/reparaciones`}>
                <Wrench />
                Reparaciones
              </Link>
            </Button>
          )}
          {entryButton}
        </div>
      </div>

      <PendingReviewBanner />

      <div className="flex flex-col gap-3">
        <div className="flex gap-2">
          <ScannerInput
            className="flex-1"
            onScan={handleScan}
            placeholder="Escanea un código o una serie"
            aria-label="Escanear código o serie"
          />
          <Button
            type="button"
            variant={mode === "camera" ? "default" : "outline"}
            className="h-12"
            onClick={() => changeMode(mode === "camera" ? "gun" : "camera")}
            aria-label={mode === "camera" ? "Cerrar cámara" : "Escanear con la cámara"}
          >
            <Camera />
            {mode === "camera" ? "Cerrar" : "Escanear"}
          </Button>
        </div>
        {mode === "camera" && (
          <CameraScanner
            onScan={handleScan}
            onClose={() => changeMode("gun")}
            onDenied={(message) => {
              toast.error(message, { duration: 10_000 });
              changeMode("gun");
            }}
          />
        )}
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <div className="relative flex-1 sm:min-w-56">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar producto o serie"
              className="pl-9"
              aria-label="Buscar"
            />
          </div>
          <FilterSelect
            label="Ubicación"
            allLabel="Ubicación: todas"
            value={location}
            onChange={setLocation}
            options={locations}
          />
          <FilterSelect
            label="Condición"
            allLabel="Condición: todas"
            value={condition}
            onChange={setCondition}
            options={CONDITIONS.map((value) => ({ value, label: CONDITION_LABELS[value] }))}
          />
          <FilterSelect
            label="Proveedor"
            allLabel="Proveedor: todos"
            value={supplierId}
            onChange={setSupplierId}
            options={data.suppliers.map((supplier) => ({
              value: supplier.id,
              label: supplier.name,
            }))}
          />
          <FilterSelect
            label="Categoría"
            allLabel="Categoría: todas"
            value={category}
            onChange={setCategory}
            options={data.categories.map((value) => ({ value, label: value }))}
          />
        </div>
      </div>

      {error && <p className="text-sm text-destructive">No se pudo cargar el inventario.</p>}

      <Tabs defaultValue="stock">
        <TabsList>
          <TabsTrigger value="stock">Por producto</TabsTrigger>
          <TabsTrigger value="units">
            Series <span className="ml-1 font-mono text-muted-foreground">{units.length}</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="stock" className="flex flex-col gap-3">
          {/* Ajustes 4: el aviso está siempre, para que se entienda que asignar (y desde 1.9.6
              mandar varios al carrito) empieza por marcar casillas. Lo marcado se trabaja en la
              barra de abajo, a la mano del pulgar. */}
          {selected.size === 0 && (transferAccess.canAssign || canQuickSell) && rows.length > 0 && (
            <p className="flex items-center gap-2 rounded-xl border border-dashed border-border bg-card px-3 py-2 text-sm text-muted-foreground">
              <ListChecks className="size-4 shrink-0 text-primary-text" aria-hidden />
              {transferAccess.canAssign && canQuickSell
                ? "Marca las casillas para asignar a un punto o mandar varios al carrito (la de arriba marca todo lo que ves)."
                : transferAccess.canAssign
                  ? "Para asignar a un punto, marca las casillas de lo que va (la de arriba marca todo lo que ves)."
                  : "Marca las casillas para mandar varios al carrito (la de arriba marca todo lo que ves)."}
            </p>
          )}
          {isLoading && <Skeleton className="h-48 w-full" />}
          {!isLoading && rows.length === 0 && (
            <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border p-10 text-center">
              <Warehouse className="size-6 text-muted-foreground" aria-hidden />
              {data.stock.some((entry) => entry.qty > 0) ? (
                <p className="text-sm text-muted-foreground">Nada coincide con los filtros.</p>
              ) : (
                <>
                  <p className="max-w-sm text-sm text-muted-foreground">
                    Todavía no hay inventario. Si ya tienes la mercancía, dale entrada directa; si
                    la vas a comprar, entra al recibir su orden de compra. Desde aquí la vendes o la
                    asignas a un punto.
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    {entryButton}
                    <Button asChild variant="outline">
                      <Link href={`/${slug}/compras`}>Órdenes de compra</Link>
                    </Button>
                  </div>
                </>
              )}
            </div>
          )}
          {rows.length > 0 && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    <Checkbox
                      aria-label="Seleccionar todo"
                      checked={selectedRows.length === rows.length}
                      onCheckedChange={(checked) =>
                        setSelected(
                          checked === true ? new Set(rows.map((row) => row.id)) : new Set(),
                        )
                      }
                    />
                  </TableHead>
                  <TableHead>Producto</TableHead>
                  <TableHead>Ubicación</TableHead>
                  <TableHead>Condición</TableHead>
                  <TableHead className="text-right">Piezas</TableHead>
                  <TableHead className="w-12" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {rowPages.pageItems.map((row) => {
                  const product = productsById[row.productId];
                  const movable =
                    access.canMove &&
                    isStockLocation(row.locationId) &&
                    row.condition !== "in_repair";
                  return (
                    <TableRow
                      key={row.id}
                      data-state={selected.has(row.id) ? "selected" : undefined}
                    >
                      <TableCell>
                        <Checkbox
                          aria-label={`Marcar ${product ? productDisplayName(product) : "fila"}`}
                          checked={selected.has(row.id)}
                          onCheckedChange={(checked) => toggle(row.id, checked === true)}
                        />
                      </TableCell>
                      <TableCell>
                        <button
                          type="button"
                          onClick={() => setSheetProductId(row.productId)}
                          className="text-left font-medium text-foreground hover:underline"
                        >
                          {product ? productDisplayName(product) : "Producto"}
                          <Info
                            className="ml-1.5 hidden size-3.5 align-[-2px] text-muted-foreground md:inline"
                            aria-hidden
                          />
                        </button>
                        {product?.serialized && (
                          <span className="ml-2 text-xs text-muted-foreground">por serie</span>
                        )}
                      </TableCell>
                      <TableCell label="Ubicación" className="text-muted-foreground">
                        {data.locationLabel(row.locationId)}
                      </TableCell>
                      <TableCell label="Condición">
                        <ConditionBadge condition={row.condition as Condition} />
                      </TableCell>
                      <TableCell label="Piezas" className="text-right font-mono">
                        {row.qty}
                      </TableCell>
                      <TableActionsCell>
                        {/* En la computadora el nombre ya abre el detalle; en el teléfono no se
                            notaba, por eso el botón (y así caben las acciones en la tabla). */}
                        <Button
                          size="sm"
                          variant="ghost"
                          className="md:hidden"
                          onClick={() => setSheetProductId(row.productId)}
                        >
                          <Info />
                          Detalle
                        </Button>
                        {sellsHere(row) && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              setCartTarget({ productId: row.productId, condition: row.condition })
                            }
                          >
                            <ShoppingCart />
                            Al carrito
                          </Button>
                        )}
                        {movable && !product?.serialized && (
                          <PieceActionsMenu
                            selection={quantitySelection(row)}
                            canRepair={row.locationId === MAIN_LOCATION_ID}
                            onAction={openAction}
                          />
                        )}
                      </TableActionsCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
          <SelectionBar
            count={selected.size}
            summary={
              <>
                <span className="font-mono">{selectedRows.length}</span>{" "}
                {selectedRows.length === 1 ? "marcado" : "marcados"} ·{" "}
                <span className="font-mono">{selectedPieces}</span> pza
              </>
            }
            note={selectionNote}
            onClear={() => setSelected(new Set())}
          >
            {canQuickSell && (
              <Button
                disabled={cartable.length === 0 || !bulkCart.ready}
                onClick={addSelectedToCart}
              >
                {cartable.length > 0 && !bulkCart.ready ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <ShoppingCart />
                )}
                Al carrito
                {cartable.length > 0 && <span className="font-mono">{cartable.length}</span>}
              </Button>
            )}
            {transferAccess.canAssign && (
              <Button
                variant={canQuickSell ? "outline" : "default"}
                disabled={assignable.length === 0}
                onClick={openAssign}
              >
                <Send />
                Asignar
                {assignable.length > 0 && <span className="font-mono">{assignablePieces}</span>}
              </Button>
            )}
          </SelectionBar>
          <PaginationBar {...rowPages} onPageChange={rowPages.setPage} />
        </TabsContent>

        <TabsContent value="units">
          {units.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">
              No hay unidades serializadas que coincidan.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Serie</TableHead>
                  <TableHead>Producto</TableHead>
                  <TableHead>Ubicación</TableHead>
                  <TableHead>Condición</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {unitPages.pageItems.map((unit) => {
                  const product = productsById[unit.productId];
                  return (
                    <TableRow key={unit.id}>
                      <TableCell>
                        <Link
                          href={`/${slug}/inventario/unidades/${unit.id}`}
                          className="font-mono font-medium text-foreground hover:underline"
                        >
                          {unit.serial}
                        </Link>
                      </TableCell>
                      <TableCell label="Producto" className="text-muted-foreground">
                        {product ? productDisplayName(product) : "Producto"}
                      </TableCell>
                      <TableCell label="Ubicación" className="text-muted-foreground">
                        {data.locationLabel(unit.locationId)}
                        {isRepairLocation(unit.locationId) && (
                          <Wrench className="ml-1 inline size-3.5" aria-hidden />
                        )}
                      </TableCell>
                      <TableCell label="Condición">
                        <ConditionBadge condition={unit.condition} />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
          <PaginationBar {...unitPages} onPageChange={unitPages.setPage} />
        </TabsContent>
      </Tabs>

      <ProductInventorySheet
        data={data}
        productId={sheetProductId}
        onClose={() => setSheetProductId(null)}
        onAction={openAction}
        pricing={transferAccess.canAssign ? pricing : undefined}
        costs={access.seesCosts ? costs : undefined}
        onAddToCart={
          canQuickSell
            ? (target) => {
                setSheetProductId(null);
                setCartTarget(target);
              }
            : undefined
        }
        sellsHere={sellsHere}
      />
      <AddToCartDialog target={cartTarget} onClose={() => setCartTarget(null)} />
      <ReclassifyDialog
        key={`reclassify-${requestKey}`}
        workspaceId={data.workspaceId}
        selection={forAction("reclassify")}
        onClose={closeRequest}
      />
      <SendToRepairDialog
        key={`repair-${requestKey}`}
        workspaceId={data.workspaceId}
        selection={forAction("repair")}
        suppliers={data.suppliers}
        onClose={closeRequest}
      />
      {assignSeeds && (
        <TransferDialog
          key={`assign-${requestKey}`}
          workspaceId={data.workspaceId}
          open
          onClose={() => setAssignSeeds(null)}
          branches={data.branches}
          seeds={assignSeeds}
          productsById={productsById}
          directPrices={pricing}
          costs={access.seesCosts ? costs : undefined}
          onSaved={() => setSelected(new Set())}
        />
      )}
      <WriteOffDialog
        key={`writeoff-${requestKey}`}
        workspaceId={data.workspaceId}
        selection={forAction("writeOff")}
        onClose={closeRequest}
      />
      {quickCreate && (
        <ProductFormDialog
          workspaceId={data.workspaceId}
          mode={{ kind: "create", ...newProductFromQuery(quickCreate.name) }}
          canSetDirectPrice={catalog.canSetDirectPrice}
          suppliers={data.suppliers}
          categories={[]}
          withEntry="entry"
          open
          onOpenChange={(open) => {
            if (!open) setQuickCreate(null);
          }}
          onSaved={(productId, saved) => {
            quickCreate.onCreated(productId, saved);
            setQuickCreate(null);
          }}
        />
      )}
    </div>
  );
}
