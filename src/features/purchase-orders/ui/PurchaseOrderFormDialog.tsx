"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Boxes, Loader2, Package, Trash2, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { productDisplayName, type Product } from "@/entities/product";
import { MAX_ORDER_PHOTOS, type PurchaseOrder } from "@/entities/purchase-order";
import type { Supplier } from "@/entities/supplier";
import { urlsToGallery, type GalleryItem } from "@/shared/lib/gallery";
import { formatCents } from "@/shared/lib/format";
import { centsToInput, parsePesosInput } from "@/shared/lib/money";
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
import { ImageGalleryField } from "@/shared/ui/image-gallery-field";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";
import { ProductFormDialog } from "@/features/products";
import { SupplierPicker } from "@/features/suppliers";
import { Combobox } from "@/shared/ui/combobox";
import { savePurchaseOrder } from "../api/purchase-orders";
import {
  lineFormCents,
  msToDateInput,
  orderToForm,
  purchaseOrderFormSchema,
  type PurchaseOrderFormValues,
} from "../model/form";

type PurchaseOrderFormDialogProps = {
  workspaceId: string;
  order?: PurchaseOrder;
  products: Product[];
  suppliers: Supplier[];
  trigger: React.ReactNode;
  onSaved?: (orderId: string) => void;
};

/**
 * Alta o edición de una orden de compra (D-4.1): proveedor, fecha, lo pagado, fotos y líneas
 * mixtas. Las líneas que ya tienen piezas recibidas no se quitan ni cambian de producto (el
 * servidor también lo impide).
 */
export function PurchaseOrderFormDialog({
  workspaceId,
  order,
  products,
  suppliers,
  trigger,
  onSaved,
}: PurchaseOrderFormDialogProps) {
  const [open, setOpen] = useState(false);
  const [gallery, setGallery] = useState<GalleryItem[]>([]);
  /** Línea que pidió dar de alta un producto en el momento, con lo que se había buscado. */
  const [creatingProduct, setCreatingProduct] = useState<{ index: number; name: string } | null>(
    null,
  );
  const form = useForm<PurchaseOrderFormValues>({
    resolver: zodResolver(purchaseOrderFormSchema),
    // La fecha de hoy se pone al abrir (`handleOpenChange`), no en render.
    defaultValues: orderToForm(order ?? null, ""),
  });
  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = form;
  const { fields, append, remove } = useFieldArray({ control, name: "lines" });
  const lines = useWatch({ control, name: "lines" }) ?? [];
  const totalPaid = useWatch({ control, name: "totalPaid" }) ?? "";
  const linesCents = lines.reduce((sum, line) => sum + (line ? lineFormCents(line) : 0), 0);
  const paidCents = parsePesosInput(totalPaid);
  const difference = paidCents === null || Number.isNaN(paidCents) ? null : paidCents - linesCents;

  const activeProducts = products.filter((product) => !product.archivedAt);
  const productOptions = activeProducts.map((product) => ({
    value: product.id,
    label: productDisplayName(product),
    description: product.category,
    keywords: product.barcodes,
  }));
  const categories = [
    ...new Set(products.flatMap((product) => (product.category ? [product.category] : []))),
  ].sort((a, b) => a.localeCompare(b, "es"));
  const vendors = suppliers.filter(
    (supplier) =>
      (supplier.type === "vendor" && !supplier.archivedAt) || supplier.id === order?.supplierId,
  );

  function handleOpenChange(next: boolean) {
    if (next) {
      reset(orderToForm(order ?? null, msToDateInput(Date.now())));
      setGallery(urlsToGallery(order?.photos ?? []));
    }
    setOpen(next);
  }

  async function onSubmit(values: PurchaseOrderFormValues) {
    try {
      const result = await savePurchaseOrder({
        workspaceId,
        order: order ?? null,
        values,
        gallery,
      });
      if (result.warnings.length > 0) {
        toast.warning(order ? "Orden guardada con avisos" : "Orden creada con avisos", {
          description: result.warnings.join(" "),
        });
      } else {
        toast.success(order ? "Orden actualizada" : "Orden creada");
      }
      setOpen(false);
      onSaved?.(result.orderId);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo guardar la orden");
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogTrigger asChild>{trigger}</DialogTrigger>
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{order ? `Editar ${order.folio}` : "Nueva orden de compra"}</DialogTitle>
            <DialogDescription>
              Una compra: productos con su costo por pieza, lotes surtidos con su total, o las dos.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5" noValidate>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="po-supplier">Proveedor</Label>
                <Controller
                  control={control}
                  name="supplierId"
                  render={({ field }) => (
                    <SupplierPicker
                      id="po-supplier"
                      workspaceId={workspaceId}
                      suppliers={vendors}
                      value={field.value || null}
                      onChange={(next) => field.onChange(next ?? "")}
                      noneLabel="Sin proveedor"
                    />
                  )}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="po-date">Fecha de compra</Label>
                <Input
                  id="po-date"
                  type="date"
                  className="font-mono"
                  {...register("purchasedOn")}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="po-paid">Total pagado</Label>
                <Input
                  id="po-paid"
                  inputMode="decimal"
                  placeholder="0.00"
                  className="font-mono"
                  aria-invalid={Boolean(errors.totalPaid)}
                  {...register("totalPaid")}
                />
                {errors.totalPaid && (
                  <p className="text-xs text-destructive">{errors.totalPaid.message}</p>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label>Líneas</Label>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      append({ kind: "item", productId: "", label: "", qty: "1", unitCost: "" })
                    }
                  >
                    <Package />
                    Pieza
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => append({ kind: "bundle", label: "", total: "" })}
                  >
                    <Boxes />
                    Lote surtido
                  </Button>
                </div>
              </div>
              {errors.lines?.root && (
                <p className="text-xs text-destructive">{errors.lines.root.message}</p>
              )}
              {errors.lines?.message && (
                <p className="text-xs text-destructive">{errors.lines.message}</p>
              )}
              {fields.length === 0 && (
                <p className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
                  Agrega un producto con su costo por pieza, o un lote surtido (caja, bolsa,
                  tarima…) con su total.
                </p>
              )}
              <ul className="flex flex-col gap-2">
                {fields.map((field, index) => {
                  const line = lines[index];
                  const locked = (field.receivedQty ?? 0) > 0;
                  const lineErrors = errors.lines?.[index] as
                    Record<string, { message?: string }> | undefined;
                  return (
                    <li
                      key={field.id}
                      className="flex flex-col gap-3 rounded-lg border border-border bg-card p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                          {field.kind === "bundle" ? (
                            <Boxes className="size-4" aria-hidden />
                          ) : (
                            <Package className="size-4" aria-hidden />
                          )}
                          {field.kind === "bundle" ? "Lote surtido" : "Pieza con costo"}
                          {locked && (
                            <span className="font-mono text-xs text-muted-foreground">
                              · {field.receivedQty} recibidas
                            </span>
                          )}
                        </span>
                        <span className="flex items-center gap-2">
                          <span className="font-mono text-sm text-foreground">
                            {line ? formatCents(lineFormCents(line)) : ""}
                          </span>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            disabled={locked}
                            onClick={() => remove(index)}
                            aria-label="Quitar línea"
                          >
                            <Trash2 />
                          </Button>
                        </span>
                      </div>
                      {field.kind === "item" ? (
                        <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,0.6fr)_minmax(0,1fr)]">
                          <Controller
                            control={control}
                            name={`lines.${index}.productId`}
                            render={({ field: productField }) => (
                              <div className="flex flex-col gap-1.5">
                                <Label className="text-xs text-muted-foreground">Producto</Label>
                                <Combobox
                                  aria-label="Producto"
                                  value={productField.value || null}
                                  onChange={(next) => productField.onChange(next ?? "")}
                                  disabled={locked}
                                  placeholder="Elige el producto"
                                  searchPlaceholder="Nombre, marca, modelo o código"
                                  emptyText="Ningún producto con eso"
                                  options={productOptions}
                                  create={{
                                    label: "Nuevo producto",
                                    onCreate: (name) => setCreatingProduct({ index, name }),
                                  }}
                                />
                                {lineErrors?.productId && (
                                  <p className="text-xs text-destructive">
                                    {lineErrors.productId.message}
                                  </p>
                                )}
                              </div>
                            )}
                          />
                          <div className="flex flex-col gap-1.5">
                            <Label
                              htmlFor={`po-line-${index}-qty`}
                              className="text-xs text-muted-foreground"
                            >
                              Piezas
                            </Label>
                            <Input
                              id={`po-line-${index}-qty`}
                              inputMode="numeric"
                              className="font-mono"
                              placeholder="1"
                              {...register(`lines.${index}.qty`)}
                            />
                          </div>
                          <div className="flex flex-col gap-1.5">
                            <Label
                              htmlFor={`po-line-${index}-cost`}
                              className="text-xs text-muted-foreground"
                            >
                              ¿Cuánto te costó cada una?
                            </Label>
                            <Input
                              id={`po-line-${index}-cost`}
                              inputMode="decimal"
                              className="font-mono"
                              placeholder="0.00"
                              {...register(`lines.${index}.unitCost`)}
                            />
                          </div>
                        </div>
                      ) : (
                        <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                          <div className="flex flex-col gap-1.5">
                            <Label
                              htmlFor={`po-line-${index}-label`}
                              className="text-xs text-muted-foreground"
                            >
                              Nombre del lote
                            </Label>
                            <Input
                              id={`po-line-${index}-label`}
                              placeholder="Lote de saldos del proveedor"
                              {...register(`lines.${index}.label`)}
                            />
                          </div>
                          <div className="flex flex-col gap-1.5">
                            <Label
                              htmlFor={`po-line-${index}-total`}
                              className="text-xs text-muted-foreground"
                            >
                              ¿Cuánto pagaste por todo el lote?
                            </Label>
                            <Input
                              id={`po-line-${index}-total`}
                              inputMode="decimal"
                              className="font-mono"
                              placeholder="0.00"
                              {...register(`lines.${index}.total`)}
                            />
                          </div>
                        </div>
                      )}
                      {lineErrors &&
                        ["qty", "unitCost", "label", "total"].map((key) =>
                          lineErrors[key]?.message ? (
                            <p key={key} className="text-xs text-destructive">
                              {lineErrors[key]?.message}
                            </p>
                          ) : null,
                        )}
                    </li>
                  );
                })}
              </ul>
              {fields.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted px-3 py-2 text-sm">
                  <span className="text-muted-foreground">Suma de líneas</span>
                  <span className="font-mono text-foreground">{formatCents(linesCents)}</span>
                </div>
              )}
              {difference !== null && difference !== 0 && fields.length > 0 && (
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <TriangleAlert className="size-3.5" aria-hidden />
                  Lo pagado no cuadra con las líneas por{" "}
                  <span className="font-mono">{formatCents(Math.abs(difference))}</span>. Puedes
                  guardar igual.
                </p>
              )}
            </div>

            <ImageGalleryField
              value={gallery}
              onChange={setGallery}
              max={MAX_ORDER_PHOTOS}
              hint="el lote, la nota o el ticket. "
            />

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="po-notes">Notas</Label>
              <Textarea id="po-notes" rows={2} {...register("notes")} />
            </div>

            <DialogFooter>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="animate-spin" />}
                {order ? "Guardar" : "Crear orden"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      {creatingProduct && (
        <ProductFormDialog
          workspaceId={workspaceId}
          mode={{ kind: "create", name: creatingProduct.name }}
          canSetDirectPrice
          suppliers={suppliers}
          categories={categories}
          open
          onOpenChange={(next) => {
            if (!next) setCreatingProduct(null);
          }}
          withEntry="order"
          onSaved={(productId, saved) => {
            const index = creatingProduct.index;
            const options = { shouldDirty: true, shouldValidate: true };
            setValue(`lines.${index}.productId`, productId, options);
            // Lo que se escribió al darlo de alta (pedido de Charly): la línea queda con costo y
            // piezas.
            if (saved.entry?.qty) setValue(`lines.${index}.qty`, String(saved.entry.qty), options);
            const cost = saved.entry?.unitCostCents;
            if (cost !== null && cost !== undefined) {
              setValue(`lines.${index}.unitCost`, centsToInput(cost), options);
            }
          }}
        />
      )}
    </>
  );
}
