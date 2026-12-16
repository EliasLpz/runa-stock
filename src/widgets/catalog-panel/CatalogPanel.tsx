"use client";

import { Camera, ImageOff, Package, Pencil, Plus, Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { productDisplayName, setProductArchived, type Product } from "@/entities/product";
import { priceTiersOf } from "@/entities/product-pricing";
import { useCurrentWorkspaceSlug } from "@/entities/session";
import { DuplicateProductAction, ProductFormDialog } from "@/features/products";
import { CameraScanner } from "@/features/scanner";
import { formatCents } from "@/shared/lib/format";
import { matchesSearch } from "@/shared/lib/text";
import { ArchiveToggleButton } from "@/shared/ui/archive-toggle-button";
import { Badge } from "@/shared/ui/badge";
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
import { useUrlAction } from "@/shared/hooks/useUrlAction";
import { PaginationBar } from "@/shared/ui/pagination-bar";
import { HelpHint } from "@/shared/ui/help-hint";

const ALL = FILTER_ALL;
type TrackingFilter = typeof ALL | "serialized" | "quantity";

/**
 * Catálogo: búsqueda (nombre, marca, modelo o código) y filtros por categoría, proveedor y tipo.
 * Editar, duplicar y archivar están en cada fila (patrón de Runa Forge), con confirmación.
 *
 * Es el diccionario de la bodega (Ajustes 9): qué es cada producto, sin calidad ni existencias. Lo
 * que sale en la tienda se decide en Existencias de cada lugar, por producto y calidad.
 */
export function CatalogPanel() {
  const slug = useCurrentWorkspaceSlug();
  // "Nuevo producto" desde Inicio o "Ir a…" (Fase 28).
  const newAction = useUrlAction("nuevo");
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
  const [search, setSearch] = useState("");
  const [cameraOpen, setCameraOpen] = useState(false);
  const [category, setCategory] = useState<string>(ALL);
  const [supplierId, setSupplierId] = useState<string>(ALL);
  const [tracking, setTracking] = useState<TrackingFilter>(ALL);
  const [showArchived, setShowArchived] = useState(false);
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
        const query = search.trim();
        if (!query) return true;
        if (product.barcodes.includes(query)) return true;
        return matchesSearch(query, [product.name, product.brand, product.model, product.category]);
      }),
    [products, showArchived, category, supplierId, tracking, search],
  );

  const pagination = usePagination(
    visible,
    undefined,
    [search, category, supplierId, tracking, showArchived].join("|"),
  );

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Productos</h1>
          <p className="text-sm text-muted-foreground">
            Lo que manejas: qué es y cuánto vale.{" "}
            <HelpHint label="Productos y tienda en línea">
              Aquí das de alta cada producto una vez. Lo que sale en tu tienda en línea se decide en
              Existencias, por calidad.
            </HelpHint>
          </p>
        </div>
        {access.canEdit && (
          <ProductFormDialog
            workspaceId={workspaceId}
            mode={{ kind: "create" }}
            canSetDirectPrice={access.canSetDirectPrice}
            suppliers={suppliers}
            categories={categories}
            open={newAction.requested || undefined}
            onOpenChange={(next) => {
              if (!next && newAction.requested) newAction.clear();
            }}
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
        <div className="flex flex-1 gap-2">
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

      {visible.length > 0 && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Producto</TableHead>
              <TableHead>Categoría</TableHead>
              {access.canSeeSuppliers && <TableHead>Proveedor</TableHead>}
              <TableHead>Rastreo</TableHead>
              <TableHead className="text-right">Precio público</TableHead>
              {access.canSeeDirectPrice && (
                <>
                  <TableHead className="text-right">Preferente</TableHead>
                  <TableHead className="text-right">Mayoreo</TableHead>
                </>
              )}
              {access.canEdit && <TableHead className="w-0 text-right">Acciones</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {pagination.pageItems.map((product) => {
              const tiers = priceTiersOf(pricing[product.id]);
              return (
                <TableRow key={product.id}>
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
                    <>
                      <TableCell label="Preferente" className="text-right font-mono">
                        {tiers.preferredCents === null ? "—" : formatCents(tiers.preferredCents)}
                      </TableCell>
                      <TableCell label="Mayoreo" className="text-right font-mono">
                        {tiers.wholesaleCents === null ? (
                          "—"
                        ) : (
                          <>
                            {formatCents(tiers.wholesaleCents)}
                            <span className="block text-xs text-muted-foreground">
                              desde {tiers.wholesaleMinQty} pzas
                            </span>
                          </>
                        )}
                      </TableCell>
                    </>
                  )}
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
                          tiers={tiers}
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
            tiers: priceTiersOf(pricing[editing.id]),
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
