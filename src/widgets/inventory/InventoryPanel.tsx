"use client";

import { Camera, PackagePlus, Search, Send, Warehouse, Wrench, X } from "lucide-react";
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
} from "@/entities/inventory";
import { MAIN_LOCATION_ID } from "@/entities/location";
import { normalizeBarcode, productDisplayName } from "@/entities/product";
import { usePricingMap } from "@/entities/product-pricing";
import { useCurrentWorkspaceSlug } from "@/entities/session";
import { useTransferAccess } from "@/entities/team";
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
import { InventoryEntryDialog } from "@/features/receiving";
import { buildDraftLines, TransferDialog, type DraftLine } from "@/features/transfers";
import { matchesSearch } from "@/shared/lib/text";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Checkbox } from "@/shared/ui/checkbox";
import { Input } from "@/shared/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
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
import type { ActionRequest, PieceAction } from "./actions";
import { PieceActionsMenu } from "./PieceActionsMenu";
import { ProductInventorySheet } from "./ProductInventorySheet";
import { useInventoryData } from "./useInventoryData";

const ALL = "__all__";

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="w-full sm:w-44" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{label}: todas</SelectItem>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/**
 * Inventario global (D-5.1): matriz producto × ubicación × condición de toda la bodega, con
 * filtros, escáner (código → producto, serie → su ficha) y selección múltiple (base de la Fase 6).
 */
export function InventoryPanel() {
  const slug = useCurrentWorkspaceSlug();
  const router = useRouter();
  const data = useInventoryData();
  const { access, productsById, isLoading, error } = data;
  const transferAccess = useTransferAccess();
  const { pricing } = usePricingMap(transferAccess.canAssign ? data.workspaceId : null);
  const [assignSeeds, setAssignSeeds] = useState<DraftLine[] | null>(null);
  const [search, setSearch] = useState("");
  const [location, setLocation] = useState(ALL);
  const [condition, setCondition] = useState(ALL);
  const [supplierId, setSupplierId] = useState(ALL);
  const [category, setCategory] = useState(ALL);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [sheetProductId, setSheetProductId] = useState<string | null>(null);
  const [request, setRequest] = useState<ActionRequest | null>(null);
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

  const selectedRows = rows.filter((row) => selected.has(row.id));
  const selectedPieces = selectedRows.reduce((sum, row) => sum + row.qty, 0);
  // Se asigna desde la principal (D-6.6) y nada de lo que está en reparación.
  const assignable = selectedRows.filter(
    (row) => row.locationId === MAIN_LOCATION_ID && row.condition !== "in_repair",
  );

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
      trigger={
        <Button>
          <PackagePlus />
          Entrada de inventario
        </Button>
      }
    />
  ) : null;
  const forAction = (action: PieceAction) =>
    request?.action === action ? request.selection : null;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Inventario</h1>
          <p className="text-sm text-muted-foreground">
            Todo lo que hay, dónde está y en qué estado.
          </p>
        </div>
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
          >
            <Camera />
            <span className="max-sm:sr-only">
              {mode === "camera" ? "Usar pistola" : "Usar cámara"}
            </span>
          </Button>
        </div>
        {mode === "camera" && (
          <CameraScanner
            onScan={handleScan}
            onClose={() => changeMode("gun")}
            onDenied={(message) => {
              toast.error(message);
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
            value={location}
            onChange={setLocation}
            options={locations}
          />
          <FilterSelect
            label="Condición"
            value={condition}
            onChange={setCondition}
            options={CONDITIONS.map((value) => ({ value, label: CONDITION_LABELS[value] }))}
          />
          <FilterSelect
            label="Proveedor"
            value={supplierId}
            onChange={setSupplierId}
            options={data.suppliers.map((supplier) => ({
              value: supplier.id,
              label: supplier.name,
            }))}
          />
          <FilterSelect
            label="Categoría"
            value={category}
            onChange={setCategory}
            options={data.categories.map((value) => ({ value, label: value }))}
          />
        </div>
      </div>

      {error && <p className="text-sm text-destructive">No se pudo cargar el inventario.</p>}

      <Tabs defaultValue="stock">
        <TabsList>
          <TabsTrigger value="stock">Existencias</TabsTrigger>
          <TabsTrigger value="units">
            Series <span className="ml-1 font-mono text-muted-foreground">{units.length}</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="stock" className="flex flex-col gap-3">
          {selected.size > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/50 px-3 py-2 text-sm">
              <span className="text-foreground">
                <span className="font-mono">{selectedRows.length}</span> fila(s) ·{" "}
                <span className="font-mono">{selectedPieces}</span> pieza(s)
              </span>
              <div className="flex gap-2">
                {transferAccess.canAssign && (
                  <Button size="sm" disabled={assignable.length === 0} onClick={openAssign}>
                    <Send />
                    Asignar a punto
                  </Button>
                )}
                <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
                  <X />
                  Limpiar
                </Button>
              </div>
            </div>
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
                {rows.map((row) => {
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
                          aria-label="Seleccionar"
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
                        </button>
                        {product?.serialized && (
                          <span className="ml-2 text-xs text-muted-foreground">por serie</span>
                        )}
                      </TableCell>
                      <TableCell label="Ubicación" className="text-muted-foreground">
                        {data.locationLabel(row.locationId)}
                      </TableCell>
                      <TableCell label="Condición">
                        <Badge variant={row.condition === "good" ? "secondary" : "outline"}>
                          {CONDITION_LABELS[row.condition as Condition]}
                        </Badge>
                      </TableCell>
                      <TableCell label="Piezas" className="text-right font-mono">
                        {row.qty}
                      </TableCell>
                      <TableActionsCell>
                        {movable && !product?.serialized && (
                          <PieceActionsMenu
                            selection={quantitySelection(row)}
                            canRepair={row.locationId === MAIN_LOCATION_ID}
                            onAction={openAction}
                          />
                        )}
                        {movable && product?.serialized && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setSheetProductId(row.productId)}
                          >
                            Series
                          </Button>
                        )}
                      </TableActionsCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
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
                {units.map((unit) => {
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
                        <Badge variant="outline">{CONDITION_LABELS[unit.condition]}</Badge>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </TabsContent>
      </Tabs>

      <ProductInventorySheet
        data={data}
        productId={sheetProductId}
        onClose={() => setSheetProductId(null)}
        onAction={openAction}
      />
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
          onSaved={() => setSelected(new Set())}
        />
      )}
      <WriteOffDialog
        key={`writeoff-${requestKey}`}
        workspaceId={data.workspaceId}
        selection={forAction("writeOff")}
        onClose={closeRequest}
      />
    </div>
  );
}
