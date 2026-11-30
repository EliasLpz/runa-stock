"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import {
  duplicateProductInput,
  MAX_PRODUCT_IMAGES,
  productInputSchema,
  type Product,
  type ProductInput,
} from "@/entities/product";
import { useCurrentUserId } from "@/entities/session";
import type { Supplier } from "@/entities/supplier";
import { logger } from "@/shared/lib/logger";
import { centsToInput } from "@/shared/lib/money";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Switch } from "@/shared/ui/switch";
import { ImageGalleryField } from "@/shared/ui/image-gallery-field";
import { SupplierPicker } from "@/features/suppliers";
import { Textarea } from "@/shared/ui/textarea";
import { saveProduct } from "../api/save-product";
import { urlsToGallery, type GalleryItem } from "../model/gallery";
import { BarcodeListField } from "./BarcodeListField";

export type ProductFormMode =
  | { kind: "create"; barcodes?: string[]; name?: string }
  | { kind: "edit"; product: Product; directPriceCents: number | null }
  | { kind: "duplicate"; source: Product; directPriceCents: number | null };

type ProductFormDialogProps = {
  workspaceId: string;
  mode: ProductFormMode;
  /** Admin/ventas de la principal: muestra y guarda el precio de venta directa. */
  canSetDirectPrice: boolean;
  suppliers: Supplier[];
  categories: string[];
  /**
   * Sin `trigger`, el diálogo se controla con `open`/`onOpenChange` (alta rápida): quien lo usa lo
   * monta con `key` al abrirlo, así el formulario nace con los valores de `mode`.
   */
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** El segundo argumento sirve a quien da de alta en el momento (sabe ya si va por unidad). */
  onSaved?: (productId: string, saved: { name: string; serialized: boolean }) => void;
};

function defaultsFor(mode: ProductFormMode): ProductInput {
  if (mode.kind === "create") {
    return {
      // Alta desde un selector: lo que se buscó llega como nombre.
      name: mode.name ?? "",
      brand: "",
      model: "",
      category: "",
      supplierId: "",
      publicPrice: "",
      directPrice: "",
      serialized: false,
      notes: "",
      onlineVisible: true,
      // Alta rápida desde la recepción: el código escaneado llega precargado.
      barcodes: mode.barcodes ?? [],
    };
  }
  if (mode.kind === "duplicate") {
    // Duplicar no hereda códigos (D-3.3).
    const { publicPriceCents, directPriceCents, ...copy } = duplicateProductInput(
      mode.source,
      mode.directPriceCents,
    );
    return {
      ...copy,
      publicPrice: centsToInput(publicPriceCents),
      directPrice: centsToInput(directPriceCents),
    };
  }
  const { product } = mode;
  return {
    name: product.name,
    brand: product.brand ?? "",
    model: product.model ?? "",
    category: product.category ?? "",
    supplierId: product.supplierId ?? "",
    publicPrice: centsToInput(product.publicPriceCents),
    directPrice: centsToInput(mode.directPriceCents),
    serialized: product.serialized,
    notes: product.notes ?? "",
    onlineVisible: product.onlineVisible,
    barcodes: product.barcodes,
  };
}

const TITLES: Record<ProductFormMode["kind"], string> = {
  create: "Nuevo producto",
  edit: "Editar producto",
  duplicate: "Duplicar producto",
};

/** Alta, edición o duplicado de un producto, con fotos y códigos (acepta pistola). */
export function ProductFormDialog({
  workspaceId,
  mode,
  canSetDirectPrice,
  suppliers,
  categories,
  trigger,
  open: controlledOpen,
  onOpenChange,
  onSaved,
}: ProductFormDialogProps) {
  const uid = useCurrentUserId();
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = (next: boolean) => {
    setInternalOpen(next);
    onOpenChange?.(next);
  };
  const editing = mode.kind === "edit" ? mode.product : null;
  // Nace con las fotos del producto: abierto sin `trigger` (montado con `key`) no pasa por
  // `prepare`, y una edición con la galería vacía borraría las fotos al guardar.
  const [gallery, setGallery] = useState<GalleryItem[]>(() =>
    editing ? urlsToGallery(editing.images) : [],
  );
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProductInput>({
    resolver: zodResolver(productInputSchema),
    defaultValues: defaultsFor(mode),
  });

  function prepare() {
    reset(defaultsFor(mode));
    // Duplicar no copia las fotos: viven en la carpeta del original.
    setGallery(editing ? urlsToGallery(editing.images) : []);
  }

  function handleOpenChange(next: boolean) {
    if (next) prepare();
    setOpen(next);
  }

  async function onSubmit(values: ProductInput) {
    try {
      const result = await saveProduct({
        workspaceId,
        actorUid: uid,
        product: editing,
        values,
        gallery,
        canSetDirectPrice,
        previousDirectPriceCents: mode.kind === "edit" ? mode.directPriceCents : null,
      });
      if (result.barcodeErrors.length > 0) {
        toast.warning("Producto guardado, pero hubo códigos que no entraron", {
          description: result.barcodeErrors.join(" · "),
        });
      } else {
        toast.success(editing ? "Producto actualizado" : "Producto creado");
      }
      setOpen(false);
      onSaved?.(result.productId, { name: values.name, serialized: values.serialized });
    } catch (error) {
      logger.firestoreError("ProductFormDialog.onSubmit", error, {
        path: `workspaces/${workspaceId}/products`,
      });
      toast.error(error instanceof Error ? error.message : "No se pudo guardar el producto");
    }
  }

  const activeSuppliers = suppliers.filter(
    (supplier) => !supplier.archivedAt || supplier.id === editing?.supplierId,
  );

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{TITLES[mode.kind]}</DialogTitle>
          <DialogDescription>
            {mode.kind === "duplicate"
              ? "Se copian los datos y precios; los códigos y las fotos no. Nace oculto de la tienda en línea."
              : "Qué es, cuánto vale en el mercado y cómo se rastrea."}
          </DialogDescription>
        </DialogHeader>
        <form
          // Puede abrirse desde otro formulario (alta en el momento): el submit no debe subir.
          onSubmit={(event) => {
            event.stopPropagation();
            void handleSubmit(onSubmit)(event);
          }}
          className="flex flex-col gap-4"
          noValidate
        >
          <ImageGalleryField value={gallery} onChange={setGallery} max={MAX_PRODUCT_IMAGES} />

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="product-name">Nombre</Label>
            <Input
              id="product-name"
              placeholder="Nombre del producto"
              aria-invalid={Boolean(errors.name)}
              {...register("name")}
            />
            {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="product-brand">Marca</Label>
              <Input id="product-brand" placeholder="Opcional" {...register("brand")} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="product-model">Modelo</Label>
              <Input id="product-model" placeholder="Opcional" {...register("model")} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="product-category">Categoría</Label>
              <Input
                id="product-category"
                list="product-categories"
                placeholder="Escribe o elige una"
                {...register("category")}
              />
              <datalist id="product-categories">
                {categories.map((category) => (
                  <option key={category} value={category} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="product-public-price">Precio público</Label>
              <Input
                id="product-public-price"
                inputMode="decimal"
                placeholder="0.00"
                className="font-mono"
                aria-invalid={Boolean(errors.publicPrice)}
                {...register("publicPrice")}
              />
              {errors.publicPrice ? (
                <p className="text-xs text-destructive">{errors.publicPrice.message}</p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Lo que vale en el mercado. Lo ve todo el equipo y la tienda.
                </p>
              )}
            </div>
            {canSetDirectPrice && (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="product-direct-price">Precio de venta directa</Label>
                <Input
                  id="product-direct-price"
                  inputMode="decimal"
                  placeholder="0.00"
                  className="font-mono"
                  aria-invalid={Boolean(errors.directPrice)}
                  {...register("directPrice")}
                />
                {errors.directPrice ? (
                  <p className="text-xs text-destructive">{errors.directPrice.message}</p>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    En cuánto lo vendes tú. Sólo lo ve la bodega principal.
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="product-supplier">Proveedor habitual</Label>
              <Controller
                control={control}
                name="supplierId"
                render={({ field }) => (
                  <SupplierPicker
                    id="product-supplier"
                    workspaceId={workspaceId}
                    suppliers={activeSuppliers}
                    value={field.value || null}
                    onChange={(next) => field.onChange(next ?? "")}
                    noneLabel="Sin proveedor"
                  />
                )}
              />
            </div>
            <div className="flex items-start justify-between gap-3 rounded-lg border border-border p-3">
              <div className="flex flex-col gap-0.5">
                <Label htmlFor="product-serialized">Se rastrea por unidad</Label>
                <p className="text-xs text-muted-foreground">
                  Cada pieza lleva su propio número de serie y se sigue una por una. Apágalo si las
                  piezas son iguales y sólo cuentas cuántas hay.
                </p>
              </div>
              <Controller
                control={control}
                name="serialized"
                render={({ field }) => (
                  <Switch
                    id="product-serialized"
                    checked={field.value}
                    onCheckedChange={field.onChange}
                  />
                )}
              />
            </div>
          </div>

          <div className="flex items-start justify-between gap-3 rounded-lg border border-border p-3">
            <div className="flex flex-col gap-0.5">
              <Label htmlFor="product-online">Se vende en línea</Label>
              <p className="text-xs text-muted-foreground">
                Apagado, no sale en ninguna tienda en línea aunque haya existencias. Cada tienda
                decide además si lo muestra.
              </p>
            </div>
            <Controller
              control={control}
              name="onlineVisible"
              render={({ field }) => (
                <Switch
                  id="product-online"
                  checked={field.value}
                  onCheckedChange={field.onChange}
                />
              )}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="product-barcode">Códigos de barras</Label>
            <Controller
              control={control}
              name="barcodes"
              render={({ field }) => (
                <BarcodeListField
                  workspaceId={workspaceId}
                  productId={editing?.id ?? null}
                  value={field.value}
                  onChange={field.onChange}
                />
              )}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="product-notes">Notas</Label>
            <Textarea id="product-notes" rows={3} {...register("notes")} />
          </div>

          <DialogFooter>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="animate-spin" />}
              {editing ? "Guardar" : "Crear producto"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
