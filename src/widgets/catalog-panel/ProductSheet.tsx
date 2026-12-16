"use client";

import { ArrowLeft, Barcode, Copy, ImageOff, PackagePlus, Pencil } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { productDisplayName, setProductArchived } from "@/entities/product";
import { priceTiersOf, useProductCost } from "@/entities/product-pricing";
import { useCurrentWorkspaceSlug } from "@/entities/session";
import { SUPPLIER_TYPE_LABELS } from "@/entities/supplier";
import { PriceTiersDialog, ProductFormDialog } from "@/features/products";
import { InventoryEntryDialog } from "@/features/receiving";
import { formatCents } from "@/shared/lib/format";
import { cn } from "@/shared/lib/utils";
import { ArchiveToggleButton } from "@/shared/ui/archive-toggle-button";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Skeleton } from "@/shared/ui/skeleton";
import { useCatalogData } from "./useCatalogData";

function PriceRow({ label, cents, hint }: { label: string; cents: number | null; hint: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-border py-2 last:border-0">
      <div className="flex flex-col">
        <span className="text-sm text-foreground">{label}</span>
        <span className="text-xs text-muted-foreground">{hint}</span>
      </div>
      <span className="font-mono text-lg text-foreground">
        {cents === null ? "—" : formatCents(cents)}
      </span>
    </div>
  );
}

/**
 * Ficha de producto de sólo lectura (patrón de Runa: ver primero, editar con un botón). Cada
 * precio aparece según el rol en la ubicación activa (D-3.1): el público para todos, el de venta
 * directa para admin/ventas de la principal y el costo sólo para su admin.
 */
export function ProductSheet({ productId }: { productId: string }) {
  const router = useRouter();
  const slug = useCurrentWorkspaceSlug();
  const {
    workspaceId,
    access,
    products,
    isLoading,
    suppliers,
    suppliersById,
    pricing,
    categories,
  } = useCatalogData();
  const { cost } = useProductCost(access.canSeeCost ? workspaceId : null, productId);
  const [imageIndex, setImageIndex] = useState(0);
  const product = products.find((candidate) => candidate.id === productId) ?? null;

  if (isLoading) return <Skeleton className="h-96 w-full" />;
  if (!product) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-2xl border border-border bg-card p-8 text-center">
        <p className="text-sm text-muted-foreground">Este producto no existe o no tienes acceso.</p>
        <Button asChild variant="outline">
          <Link href={`/${slug}/catalogo`}>Volver al catálogo</Link>
        </Button>
      </div>
    );
  }

  const tiers = priceTiersOf(pricing[product.id]);
  const supplier = product.supplierId ? suppliersById[product.supplierId] : undefined;
  const cover = product.images[Math.min(imageIndex, product.images.length - 1)];

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link href={`/${slug}/catalogo`}>
            <ArrowLeft />
            Catálogo
          </Link>
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          {access.canSetDirectPrice && !access.canEdit && (
            <PriceTiersDialog workspaceId={workspaceId} productId={product.id} current={tiers} />
          )}
          {/* Mismo permiso que la ruta: admin de la principal (la entrada lleva costo). */}
          {access.canSeeCost && !product.archivedAt && (
            <InventoryEntryDialog
              workspaceId={workspaceId}
              products={products}
              initialProductId={product.id}
              avgCostCents={{ [product.id]: cost?.avgCostCents ?? null }}
              trigger={
                <Button size="sm" variant="outline">
                  <PackagePlus />
                  Meter mercancía
                </Button>
              }
            />
          )}
          {access.canEdit && (
            <>
              <ProductFormDialog
                workspaceId={workspaceId}
                mode={{ kind: "duplicate", source: product, tiers }}
                canSetDirectPrice={access.canSetDirectPrice}
                suppliers={suppliers}
                categories={categories}
                onSaved={(id) => router.push(`/${slug}/catalogo/${id}`)}
                trigger={
                  <Button size="sm" variant="outline">
                    <Copy />
                    Duplicar
                  </Button>
                }
              />
              {!product.archivedAt && (
                <ProductFormDialog
                  workspaceId={workspaceId}
                  mode={{ kind: "edit", product, tiers }}
                  canSetDirectPrice={access.canSetDirectPrice}
                  suppliers={suppliers}
                  categories={categories}
                  trigger={
                    <Button size="sm">
                      <Pencil />
                      Editar
                    </Button>
                  }
                />
              )}
              <ArchiveToggleButton
                archived={Boolean(product.archivedAt)}
                noun="el producto"
                description="Deja de aparecer en el catálogo y no se puede recibir ni vender. Conserva sus códigos e historial; puedes reactivarlo."
                onToggle={(archive) => setProductArchived(workspaceId, product.id, archive)}
              />
            </>
          )}
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <div className="flex flex-col gap-2">
          <div className="flex aspect-square items-center justify-center overflow-hidden rounded-2xl border border-border bg-muted">
            {cover ? (
              // eslint-disable-next-line @next/next/no-img-element -- URL de Storage con token
              <img src={cover} alt={product.name} className="size-full object-cover" />
            ) : (
              <ImageOff className="size-8 text-muted-foreground" aria-hidden />
            )}
          </div>
          {product.images.length > 1 && (
            <div className="grid grid-cols-6 gap-1.5">
              {product.images.map((url, index) => (
                <button
                  key={url}
                  type="button"
                  onClick={() => setImageIndex(index)}
                  className={cn(
                    "aspect-square overflow-hidden rounded-md border",
                    index === imageIndex ? "border-primary" : "border-border",
                  )}
                  aria-label={`Ver foto ${index + 1}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- miniatura de Storage */}
                  <img src={url} alt="" className="size-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline">
                {product.serialized ? "Por unidad (serie)" : "Por cantidad"}
              </Badge>
              {product.category && <Badge variant="secondary">{product.category}</Badge>}
              {product.archivedAt && <Badge variant="destructive">Archivado</Badge>}
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              {productDisplayName(product)}
            </h1>
            {access.canSeeSuppliers && supplier && (
              <p className="text-sm text-muted-foreground">
                {SUPPLIER_TYPE_LABELS[supplier.type]}: {supplier.name}
              </p>
            )}
          </div>

          <div className="rounded-xl border border-border bg-card px-4 py-2">
            <PriceRow
              label="Precio público"
              cents={product.publicPriceCents}
              hint="Lo que vale en el mercado"
            />
            {access.canSeeDirectPrice && (
              <>
                <PriceRow
                  label="Precio preferente"
                  cents={tiers.preferredCents}
                  hint="Para los clientes marcados como preferentes"
                />
                <PriceRow
                  label="Precio mayoreo"
                  cents={tiers.wholesaleCents}
                  hint={
                    tiers.wholesaleMinQty === null
                      ? "Sin mayoreo"
                      : `Desde ${tiers.wholesaleMinQty} piezas, se pone solo`
                  }
                />
              </>
            )}
            {access.canSeeCost && (
              <PriceRow
                label="Costo promedio"
                cents={cost?.avgCostCents ?? null}
                hint={
                  cost ? "Promedio ponderado de lo recibido" : "Se calcula al recibir mercancía"
                }
              />
            )}
          </div>

          <div className="flex flex-col gap-2">
            <h2 className="flex items-center gap-1.5 text-sm font-medium text-foreground">
              <Barcode className="size-4" aria-hidden />
              Códigos
            </h2>
            {product.barcodes.length === 0 ? (
              <p className="text-sm text-muted-foreground">Sin códigos registrados.</p>
            ) : (
              <ul className="flex flex-wrap gap-1.5">
                {product.barcodes.map((code) => (
                  <li
                    key={code}
                    className="rounded-md border border-border bg-muted px-2 py-0.5 font-mono text-xs text-foreground"
                  >
                    {code}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {product.notes && (
            <div className="flex flex-col gap-1">
              <h2 className="text-sm font-medium text-foreground">Notas</h2>
              <p className="text-sm whitespace-pre-line text-muted-foreground">{product.notes}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
