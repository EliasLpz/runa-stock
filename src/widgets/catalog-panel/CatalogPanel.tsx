"use client";

import { Globe, ImageOff, Loader2, Package, Pencil, Plus, Search, X } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { MAIN_LOCATION_ID } from "@/entities/location";
import { productDisplayName, setProductArchived, type Product } from "@/entities/product";
import { isPublishedIn, setStorefrontItems, useStorefront } from "@/entities/storefront";
import { useCurrentWorkspaceSlug } from "@/entities/session";
import { DuplicateProductAction, ProductFormDialog } from "@/features/products";
import { formatCents } from "@/shared/lib/format";
import { matchesSearch } from "@/shared/lib/text";
import { ArchiveToggleButton } from "@/shared/ui/archive-toggle-button";
import { Badge } from "@/shared/ui/badge";
import { Checkbox } from "@/shared/ui/checkbox";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { FilterSelect, FILTER_ALL } from "@/shared/ui/filter-select";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { Skeleton } from "@/shared/ui/skeleton";
import { Switch } from "@/shared/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { useCatalogData } from "./useCatalogData";
import { usePagination } from "@/shared/hooks/usePagination";
import { PaginationBar } from "@/shared/ui/pagination-bar";

const ALL = FILTER_ALL;
type TrackingFilter = typeof ALL | "serialized" | "quantity";
type OnlineFilter = typeof ALL | "online" | "hidden";

/**
 * Catálogo: búsqueda (nombre, marca, modelo o código) y filtros por categoría, proveedor y tipo.
 * Editar, duplicar y archivar están en cada fila (patrón de Runa Forge), con confirmación.
 *
 * "En línea" es la tienda de la bodega principal (séptima tanda: cada lugar en su pantalla; los
 * puntos deciden la suya en Existencias). Se prende o apaga por fila o en lote sobre los
 * seleccionados, para que con miles de productos no haya que ir uno por uno.
 */
export function CatalogPanel() {
  const slug = useCurrentWorkspaceSlug();
  const {
    workspaceId,
    access,
    products,
    isLoading,
    error,
    suppliers,
    suppliersById,
    pricing,
    categories,
  } = useCatalogData();
  const { storefront: mainStore } = useStorefront(workspaceId || null, MAIN_LOCATION_ID);
  const onlineOf = (product: Product) =>
    isPublishedIn(mainStore, product.id, product, MAIN_LOCATION_ID);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<string>(ALL);
  const [supplierId, setSupplierId] = useState<string>(ALL);
  const [tracking, setTracking] = useState<TrackingFilter>(ALL);
  const [online, setOnline] = useState<OnlineFilter>(ALL);
  const [showArchived, setShowArchived] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [bulkBusy, setBulkBusy] = useState<boolean | null>(null);
  const [editing, setEditing] = useState<Product | null>(null);
  const productNames = useMemo(() => products.map((product) => product.name), [products]);

  const visible = useMemo(
    () =>
      products.filter((product) => {
        if (Boolean(product.archivedAt) !== showArchived) return false;
        if (category !== ALL && product.category !== category) return false;
        if (supplierId !== ALL && product.supplierId !== supplierId) return false;
        if (tracking === "serialized" && !product.serialized) return false;
        if (tracking === "quantity" && product.serialized) return false;
        if (online === "online" && !isPublishedIn(mainStore, product.id, product)) return false;
        if (online === "hidden" && isPublishedIn(mainStore, product.id, product)) return false;
        const query = search.trim();
        if (!query) return true;
        if (product.barcodes.includes(query)) return true;
        return matchesSearch(query, [product.name, product.brand, product.model, product.category]);
      }),
    [products, showArchived, category, supplierId, tracking, online, search, mainStore],
  );

  const pagination = usePagination(
    visible,
    undefined,
    [search, category, supplierId, tracking, online, showArchived].join("|"),
  );

  // La selección sólo cuenta lo que se ve: cambiar un filtro no deja nada oculto seleccionado.
  const selectedIds = visible.filter((product) => selected.has(product.id)).map((p) => p.id);
  const allSelected = visible.length > 0 && selectedIds.length === visible.length;
  const canBulk = access.canEdit && !showArchived;

  function toggleSelected(productId: string, checked: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      if (checked) next.add(productId);
      else next.delete(productId);
      return next;
    });
  }

  async function setOnlineVisible(productIds: string[], visibleOnline: boolean) {
    setBulkBusy(visibleOnline);
    try {
      for (let start = 0; start < productIds.length; start += 500) {
        await setStorefrontItems(
          workspaceId,
          MAIN_LOCATION_ID,
          productIds.slice(start, start + 500),
          visibleOnline,
        );
      }
      if (productIds.length > 1) {
        toast.success(
          visibleOnline
            ? `${productIds.length} productos salen en tu tienda en línea`
            : `${productIds.length} productos ocultos de tu tienda en línea`,
        );
        setSelected(new Set());
      }
    } catch {
      toast.error("No se pudo cambiar la venta en línea");
    } finally {
      setBulkBusy(null);
    }
  }

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Catálogo</h1>
          <p className="text-sm text-muted-foreground">
            Lo que manejas: qué es, cuánto vale y cómo se rastrea.
          </p>
        </div>
        {access.canEdit && (
          <ProductFormDialog
            workspaceId={workspaceId}
            mode={{ kind: "create" }}
            canSetDirectPrice={access.canSetDirectPrice}
            suppliers={suppliers}
            categories={categories}
            trigger={
              <Button>
                <Plus />
                Nuevo producto
              </Button>
            }
          />
        )}
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3 md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar por nombre, marca, modelo o código"
            className="pl-8"
            aria-label="Buscar en el catálogo"
          />
        </div>
        <div className="grid grid-cols-2 gap-2 md:flex">
          <FilterSelect
            label="Categoría"
            allLabel="Todas las categorías"
            className="sm:w-full md:w-40"
            value={category}
            onChange={setCategory}
            options={categories.map((value) => ({ value, label: value }))}
          />
          {access.canSeeSuppliers && (
            <FilterSelect
              label="Proveedor"
              allLabel="Todos los proveedores"
              className="sm:w-full md:w-40"
              value={supplierId}
              onChange={setSupplierId}
              options={suppliers.map((supplier) => ({ value: supplier.id, label: supplier.name }))}
            />
          )}
          <Select value={tracking} onValueChange={(value) => setTracking(value as TrackingFilter)}>
            <SelectTrigger className="w-full md:w-40" aria-label="Tipo de rastreo">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Por unidad y cantidad</SelectItem>
              <SelectItem value="serialized">Por unidad (serie)</SelectItem>
              <SelectItem value="quantity">Por cantidad</SelectItem>
            </SelectContent>
          </Select>
          <Select value={online} onValueChange={(value) => setOnline(value as OnlineFilter)}>
            <SelectTrigger className="w-full md:w-40" aria-label="Venta en línea">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>En línea y ocultos</SelectItem>
              <SelectItem value="online">Se venden en línea</SelectItem>
              <SelectItem value="hidden">Ocultos en línea</SelectItem>
            </SelectContent>
          </Select>
          <div className="flex items-center gap-2 px-1">
            <Switch
              id="catalog-archived"
              checked={showArchived}
              onCheckedChange={setShowArchived}
            />
            <Label htmlFor="catalog-archived" className="text-sm whitespace-nowrap">
              Archivados
            </Label>
          </div>
        </div>
      </div>

      {isLoading && <Skeleton className="h-48 w-full" />}
      {error && <p className="text-sm text-destructive">No se pudo cargar el catálogo.</p>}
      {!isLoading && !error && visible.length === 0 && (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border p-10 text-center">
          <Package className="size-6 text-muted-foreground" aria-hidden />
          <p className="text-sm text-muted-foreground">
            {products.length === 0
              ? "Todavía no hay productos. Da de alta el primero para poder recibir mercancía."
              : "Ningún producto coincide con la búsqueda o los filtros."}
          </p>
        </div>
      )}

      {canBulk && selectedIds.length > 0 && (
        <div className="sticky top-2 z-10 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card p-2 pl-3 shadow-lg shadow-black/10">
          <span className="text-sm text-foreground">
            <span className="font-mono">{selectedIds.length}</span>{" "}
            {selectedIds.length === 1 ? "seleccionado" : "seleccionados"}
          </span>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={bulkBusy !== null}
              onClick={() => void setOnlineVisible(selectedIds, true)}
            >
              {bulkBusy === true ? <Loader2 className="animate-spin" /> : <Globe />}
              Vender en línea
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={bulkBusy !== null}
              onClick={() => void setOnlineVisible(selectedIds, false)}
            >
              {bulkBusy === false && <Loader2 className="animate-spin" />}
              Ocultar en línea
            </Button>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="Quitar selección"
              onClick={() => setSelected(new Set())}
            >
              <X />
            </Button>
          </div>
        </div>
      )}

      {visible.length > 0 && (
        <Table>
          <TableHeader>
            <TableRow>
              {canBulk && (
                <TableHead className="w-0">
                  <Checkbox
                    checked={allSelected ? true : selectedIds.length > 0 ? "indeterminate" : false}
                    onCheckedChange={(checked) =>
                      setSelected(checked === true ? new Set(visible.map((p) => p.id)) : new Set())
                    }
                    aria-label="Seleccionar todos los de la lista"
                  />
                </TableHead>
              )}
              <TableHead>Producto</TableHead>
              <TableHead>Categoría</TableHead>
              {access.canSeeSuppliers && <TableHead>Proveedor</TableHead>}
              <TableHead>Rastreo</TableHead>
              <TableHead className="text-right">Precio público</TableHead>
              {access.canSeeDirectPrice && (
                <TableHead className="text-right">Venta directa</TableHead>
              )}
              <TableHead>En línea</TableHead>
              {access.canEdit && <TableHead className="w-0 text-right">Acciones</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {pagination.pageItems.map((product) => {
              const direct = pricing[product.id]?.directPriceCents ?? null;
              return (
                <TableRow
                  key={product.id}
                  data-state={selected.has(product.id) ? "selected" : undefined}
                >
                  {canBulk && (
                    <TableCell className="w-0">
                      <Checkbox
                        checked={selected.has(product.id)}
                        onCheckedChange={(checked) => toggleSelected(product.id, checked === true)}
                        aria-label={`Seleccionar ${product.name}`}
                      />
                    </TableCell>
                  )}
                  <TableCell>
                    <Link
                      href={`/${slug}/catalogo/${product.id}`}
                      className="flex items-center gap-3 hover:underline"
                    >
                      <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-muted">
                        {product.images[0] ? (
                          // eslint-disable-next-line @next/next/no-img-element -- URL de Storage con token
                          <img src={product.images[0]} alt="" className="size-full object-cover" />
                        ) : (
                          <ImageOff className="size-4 text-muted-foreground" aria-hidden />
                        )}
                      </span>
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate font-medium text-foreground">
                          {productDisplayName(product)}
                        </span>
                        {product.barcodes.length > 0 && (
                          <span className="truncate font-mono text-xs text-muted-foreground">
                            {product.barcodes.join(" · ")}
                          </span>
                        )}
                      </span>
                    </Link>
                  </TableCell>
                  <TableCell label="Categoría" className="text-muted-foreground">
                    {product.category ?? "—"}
                  </TableCell>
                  {access.canSeeSuppliers && (
                    <TableCell label="Proveedor" className="text-muted-foreground">
                      {(product.supplierId && suppliersById[product.supplierId]?.name) ?? "—"}
                    </TableCell>
                  )}
                  <TableCell label="Rastreo">
                    <Badge variant="outline">
                      {product.serialized ? "Por unidad" : "Cantidad"}
                    </Badge>
                  </TableCell>
                  <TableCell label="Precio público" className="text-right font-mono">
                    {product.publicPriceCents === null
                      ? "—"
                      : formatCents(product.publicPriceCents)}
                  </TableCell>
                  {access.canSeeDirectPrice && (
                    <TableCell label="Venta directa" className="text-right font-mono">
                      {direct === null ? "—" : formatCents(direct)}
                    </TableCell>
                  )}
                  <TableCell label="En línea">
                    {access.canEdit && !product.archivedAt ? (
                      <Switch
                        checked={onlineOf(product)}
                        onCheckedChange={(checked) => void setOnlineVisible([product.id], checked)}
                        aria-label={`Vender ${product.name} en línea`}
                      />
                    ) : (
                      <Badge variant="outline">{onlineOf(product) ? "Sí" : "Oculto"}</Badge>
                    )}
                  </TableCell>
                  {access.canEdit && (
                    <TableCell label="Acciones" className="text-right">
                      <div className="flex items-center justify-end gap-0.5">
                        {!product.archivedAt && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Editar ${product.name}`}
                            title="Editar"
                            onClick={() => setEditing(product)}
                          >
                            <Pencil />
                          </Button>
                        )}
                        <DuplicateProductAction
                          workspaceId={workspaceId}
                          product={product}
                          directPriceCents={direct}
                          canSetDirectPrice={access.canSetDirectPrice}
                          existingNames={productNames}
                        />
                        <ArchiveToggleButton
                          iconOnly
                          archived={Boolean(product.archivedAt)}
                          noun={`"${product.name}"`}
                          description="Deja de aparecer en el catálogo y no se puede recibir ni vender. Conserva sus códigos e historial; puedes reactivarlo."
                          onToggle={(archive) =>
                            setProductArchived(workspaceId, product.id, archive)
                          }
                        />
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
      <PaginationBar {...pagination} onPageChange={pagination.setPage} />

      {editing && (
        <ProductFormDialog
          key={editing.id}
          workspaceId={workspaceId}
          mode={{
            kind: "edit",
            product: editing,
            directPriceCents: pricing[editing.id]?.directPriceCents ?? null,
          }}
          canSetDirectPrice={access.canSetDirectPrice}
          suppliers={suppliers}
          categories={categories}
          open
          onOpenChange={(open) => {
            if (!open) setEditing(null);
          }}
        />
      )}
    </div>
  );
}
