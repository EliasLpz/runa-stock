"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, Loader2 } from "lucide-react";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import {
  duplicateProductInput,
  MAX_PRODUCT_IMAGES,
  productInputSchema,
  type Product,
  type ProductInput,
} from "@/entities/product";
import { EMPTY_PRICE_TIERS, type PriceTiers } from "@/entities/product-pricing";
import { useCurrentUserId } from "@/entities/session";
import type { Supplier } from "@/entities/supplier";
import { logger } from "@/shared/lib/logger";
import { centsToInput } from "@/shared/lib/money";
import { cn } from "@/shared/lib/utils";
import { HelpHint } from "@/shared/ui/help-hint";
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
import { parseEntryFields, type EntryFields, type EntryFieldsMode } from "../model/entry-fields";
import { urlsToGallery, type GalleryItem } from "../model/gallery";
import { BarcodeListField } from "./BarcodeListField";

export type ProductFormMode =
  | { kind: "create"; barcodes?: string[]; name?: string }
  | { kind: "edit"; product: Product; tiers: PriceTiers }
  | { kind: "duplicate"; source: Product; tiers: PriceTiers };

type ProductFormDialogProps = {
  workspaceId: string;
  mode: ProductFormMode;
  /** Admin/ventas de la principal: muestra y guarda el precio preferente y el de mayoreo. */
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
  /**
   * Alta desde una entrada o una orden de compra (pedido de Charly, 3-dic-2026): agrega al final
   * "¿Cuánto te costó cada una?" y "Piezas", opcionales, para que lo recién creado caiga a su
   * renglón ya con costo y cantidad. No se guardan en el producto: el costo vive en la pieza.
   */
  withEntry?: EntryFieldsMode;
  /** El segundo argumento sirve a quien da de alta en el momento (sabe ya si va por unidad). */
  onSaved?: (productId: string, saved: SavedProduct) => void;
};

export type SavedProduct = {
  name: string;
  serialized: boolean;
  /** Sólo con `withEntry`: lo que se escribió en costo y piezas (null si quedó vacío). */
  entry?: EntryFields;
};

function wholesaleInputs(tiers: PriceTiers) {
  return {
    wholesalePrice: centsToInput(tiers.wholesaleCents),
    wholesaleMinQty: tiers.wholesaleMinQty === null ? "" : String(tiers.wholesaleMinQty),
  };
}

const SPRING = { type: "spring", bounce: 0.15, duration: 0.35 } as const;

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
      wholesalePrice: "",
      wholesaleMinQty: "",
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
      mode.tiers.preferredCents,
    );
    return {
      ...copy,
      publicPrice: centsToInput(publicPriceCents),
      directPrice: centsToInput(directPriceCents),
      ...wholesaleInputs(mode.tiers),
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
    directPrice: centsToInput(mode.tiers.preferredCents),
    ...wholesaleInputs(mode.tiers),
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
  withEntry,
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
  const showEntry = Boolean(withEntry) && mode.kind === "create";
  // En una entrada, lo que va por unidad cuenta sus piezas por las series; en una orden de compra
  // las piezas se piden igual.
  const qtyFromSerials = withEntry === "entry";
  const [entryCost, setEntryCost] = useState("");
  const [entryQty, setEntryQty] = useState("");
  const [entryError, setEntryError] = useState<string | null>(null);
  const serializedValue = useWatch({ control, name: "serialized" });
  // "Más datos" (Fase 28): plegado al dar de alta, abierto al editar o duplicar. Un error ahí
  // adentro lo abre (y no deja cerrarlo) para que no quede escondido.
  const [moreOpen, setMoreOpen] = useState(mode.kind !== "create");
  const moreHasErrors = Boolean(
    errors.directPrice || errors.wholesalePrice || errors.wholesaleMinQty || errors.brand,
  );
  const detailsOpen = moreOpen || moreHasErrors;

  function prepare() {
    reset(defaultsFor(mode));
    setMoreOpen(mode.kind !== "create");
    setEntryCost("");
    setEntryQty("");
    setEntryError(null);
    // Duplicar no copia las fotos: viven en la carpeta del original.
    setGallery(editing ? urlsToGallery(editing.images) : []);
  }

  function handleOpenChange(next: boolean) {
    if (next) prepare();
    setOpen(next);
  }

  async function onSubmit(values: ProductInput) {
    const parsedEntry = showEntry
      ? parseEntryFields(entryCost, entryQty, qtyFromSerials && values.serialized)
      : null;
    if (parsedEntry?.error) {
      setEntryError(parsedEntry.error);
      return;
    }
    setEntryError(null);
    try {
      const result = await saveProduct({
        workspaceId,
        actorUid: uid,
        product: editing,
        values,
        gallery,
        canSetDirectPrice,
        previousTiers: mode.kind === "edit" ? mode.tiers : EMPTY_PRICE_TIERS,
      });
      if (result.barcodeErrors.length > 0) {
        toast.warning("Producto guardado, pero hubo códigos que no entraron", {
          description: result.barcodeErrors.join(" · "),
        });
      } else {
        toast.success(editing ? "Producto actualizado" : "Producto creado");
      }
      setOpen(false);
      onSaved?.(result.productId, {
        name: values.name,
        serialized: values.serialized,
        ...(parsedEntry ? { entry: parsedEntry.entry } : {}),
      });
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
              : mode.kind === "create"
                ? "Con nombre y precio basta; lo demás, cuando quieras."
                : "Qué es, cuánto vale y cómo se rastrea."}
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
          {/* Alta rápida (Fase 28): lo mínimo a la vista (nombre, precio, código y, desde una
              entrada, costo y piezas); lo demás en "Más datos". */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="product-name">Nombre</Label>
            <Input
              id="product-name"
              placeholder="Nombre del producto"
              autoFocus={mode.kind === "create"}
              aria-invalid={Boolean(errors.name)}
              {...register("name")}
            />
            {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
          </div>

          <div className={cn("grid gap-4", showEntry ? "grid-cols-3" : "sm:grid-cols-2")}>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="product-public-price" className="flex items-center gap-1">
                {showEntry ? "Lo vendes en" : "Precio público"}
                <HelpHint label="Qué es el precio público">
                  El de siempre: lo ve todo el equipo y la tienda en línea. Lo que te costó no va
                  aquí: se pone al meter la mercancía.
                </HelpHint>
              </Label>
              <Input
                id="product-public-price"
                inputMode="decimal"
                placeholder="0.00"
                className="font-mono"
                aria-invalid={Boolean(errors.publicPrice)}
                {...register("publicPrice")}
              />
              {errors.publicPrice && (
                <p className="text-xs text-destructive">{errors.publicPrice.message}</p>
              )}
            </div>
            {showEntry && (
              <>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="product-entry-cost" className="flex items-center gap-1">
                    Te costó
                    <HelpHint label="Qué es el costo">
                      Lo que pagaste por cada pieza. Sólo lo ven quienes ven costos. Opcional: si lo
                      dejas vacío lo llenas en su renglón.
                    </HelpHint>
                  </Label>
                  <Input
                    id="product-entry-cost"
                    inputMode="decimal"
                    placeholder="0.00"
                    className="font-mono"
                    value={entryCost}
                    onChange={(event) => setEntryCost(event.target.value)}
                  />
                </div>
                {qtyFromSerials && serializedValue ? (
                  <p className="self-end pb-2 text-xs text-muted-foreground">
                    Piezas: las series que captures.
                  </p>
                ) : (
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="product-entry-qty" className="flex min-h-5 items-center">
                      Piezas
                    </Label>
                    <Input
                      id="product-entry-qty"
                      inputMode="numeric"
                      placeholder="1"
                      className="font-mono"
                      value={entryQty}
                      onChange={(event) => setEntryQty(event.target.value)}
                    />
                  </div>
                )}
              </>
            )}
          </div>
          {entryError && <p className="text-xs text-destructive">{entryError}</p>}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="product-barcode">Código de barras</Label>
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

          <button
            type="button"
            aria-expanded={detailsOpen}
            aria-controls="product-more"
            onClick={() => setMoreOpen(!detailsOpen)}
            disabled={moreHasErrors}
            className="flex items-center justify-between gap-2 rounded-lg border border-dashed border-border px-3 py-2.5 text-left text-sm text-foreground hover:bg-muted/50 disabled:cursor-default"
          >
            <span className="flex flex-col">
              <span className="font-medium">Más datos</span>
              <span className="text-xs text-muted-foreground">
                Fotos, marca, categoría, otros precios, proveedor y notas
              </span>
            </span>
            <motion.span animate={{ rotate: detailsOpen ? 180 : 0 }} transition={SPRING}>
              <ChevronDown className="size-4 text-muted-foreground" aria-hidden />
            </motion.span>
          </button>

          <AnimatePresence initial={false}>
            {detailsOpen && (
              <motion.div
                id="product-more"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={SPRING}
                className="-mx-1 flex flex-col gap-4 overflow-hidden px-1"
              >
                <ImageGalleryField value={gallery} onChange={setGallery} max={MAX_PRODUCT_IMAGES} />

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

                {canSetDirectPrice && (
                  <div className="grid gap-4 sm:grid-cols-3">
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="product-direct-price" className="flex items-center gap-1">
                        Precio preferente
                        <HelpHint label="Qué es el precio preferente">
                          Para los clientes que marques como preferentes. Sólo lo ve la bodega
                          principal; no es lo que te costó.
                        </HelpHint>
                      </Label>
                      <Input
                        id="product-direct-price"
                        inputMode="decimal"
                        placeholder="Opcional"
                        className="font-mono"
                        aria-invalid={Boolean(errors.directPrice)}
                        {...register("directPrice")}
                      />
                      {errors.directPrice && (
                        <p className="text-xs text-destructive">{errors.directPrice.message}</p>
                      )}
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="product-wholesale-price">Precio mayoreo</Label>
                      <Input
                        id="product-wholesale-price"
                        inputMode="decimal"
                        placeholder="Opcional"
                        className="font-mono"
                        aria-invalid={Boolean(errors.wholesalePrice)}
                        {...register("wholesalePrice")}
                      />
                      {errors.wholesalePrice && (
                        <p className="text-xs text-destructive">{errors.wholesalePrice.message}</p>
                      )}
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="product-wholesale-qty" className="flex items-center gap-1">
                        Mayoreo desde
                        <HelpHint label="Cómo funciona el mayoreo">
                          Al vender esas piezas o más se pone solo el precio de mayoreo. Sólo lo ve
                          la bodega principal.
                        </HelpHint>
                      </Label>
                      <Input
                        id="product-wholesale-qty"
                        inputMode="numeric"
                        placeholder="Piezas, ej. 3"
                        className="font-mono"
                        aria-invalid={Boolean(errors.wholesaleMinQty)}
                        {...register("wholesaleMinQty")}
                      />
                      {errors.wholesaleMinQty && (
                        <p className="text-xs text-destructive">{errors.wholesaleMinQty.message}</p>
                      )}
                    </div>
                  </div>
                )}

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
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
                    <Label htmlFor="product-serialized" className="flex items-center gap-1">
                      Lleva número de serie
                      <HelpHint label="Qué es rastrear por unidad">
                        Cada pieza lleva su propio número de serie y se sigue una por una. Déjalo
                        apagado si las piezas son iguales y sólo cuentas cuántas hay.
                      </HelpHint>
                    </Label>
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

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="product-notes">Notas</Label>
                  <Textarea id="product-notes" rows={3} {...register("notes")} />
                </div>
              </motion.div>
            )}
          </AnimatePresence>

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
