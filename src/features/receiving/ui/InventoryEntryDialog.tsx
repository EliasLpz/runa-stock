"use client";

import { Camera, Loader2, PackagePlus, Plus, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  CONDITION_LABELS,
  RECEIVE_CONDITIONS,
  type ReceiveCondition,
  useReceiveDefault,
  type ReceiveDefault,
} from "@/entities/inventory";
import { productDisplayName, type Product } from "@/entities/product";
import { CameraScanner } from "@/features/scanner";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
import { formatCents } from "@/shared/lib/format";
import { centsToInput } from "@/shared/lib/money";
import { matchesSearch } from "@/shared/lib/text";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/shared/ui/responsive-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { HelpHint } from "@/shared/ui/help-hint";
import { Textarea } from "@/shared/ui/textarea";
import { createInventoryEntry } from "../api/entry";
import { draftPieces, draftsToLines, type EntryDraft } from "../model/entry";

type InventoryEntryDialogProps = {
  workspaceId: string;
  products: Product[];
  /** El costo de referencia que se propone (precio directo no; el costo promedio si lo hay). */
  avgCostCents?: Record<string, number | null>;
  /** Abre con este producto ya en la lista (desde la ficha del producto). */
  initialProductId?: string;
  /**
   * Alta de producto en el momento (Ajustes 4): quien monta el diálogo abre el formulario del
   * catálogo con lo escrito y, al guardarse, avisa para que entre a la lista.
   */
  onCreateProduct?: (
    name: string,
    onCreated: (productId: string, saved: CreatedProduct) => void,
  ) => void;
  trigger: React.ReactNode;
  /** Abierto desde fuera (acceso directo `?accion=entrada`, Fase 28). Al cerrarse avisa por
   * `onOpenChange` para que quien lo abrió limpie la URL. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};

/** Lo que avisa el alta en el momento; `entry` trae el costo y las piezas si se escribieron. */
export type CreatedProduct = {
  name: string;
  serialized: boolean;
  entry?: { unitCostCents: number | null; qty: number | null };
};

let nextKey = 0;

function draftFor(
  product: Pick<Product, "id" | "serialized">,
  avgCostCents: number | null | undefined,
  condition: ReceiveDefault,
): EntryDraft {
  nextKey += 1;
  return {
    key: `d${nextKey}`,
    productId: product.id,
    serialized: product.serialized,
    condition,
    qty: "1",
    serials: "",
    cost: avgCostCents ? centsToInput(avgCostCents) : "",
  };
}

/**
 * Entrada de inventario directa (Ajustes 2): para lo que ya está en la bodega y nunca pasó por una
 * orden de compra (el inventario con el que se arranca, un regalo, algo que apareció). Se buscan
 * los productos por nombre o código, se ponen cantidades (o series) y, si se sabe, el costo. Entra
 * a la bodega principal, lista para vender o asignar.
 */
export function InventoryEntryDialog({
  workspaceId,
  products,
  avgCostCents = {},
  initialProductId,
  onCreateProduct,
  trigger,
  open: controlledOpen,
  onOpenChange,
}: InventoryEntryDialogProps) {
  const { isOffline } = useNetworkStatus();
  const house = useReceiveDefault(workspaceId);
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen || internalOpen;
  const setOpen = (next: boolean) => {
    setInternalOpen(next);
    onOpenChange?.(next);
  };
  const [drafts, setDrafts] = useState<EntryDraft[]>([]);
  const [search, setSearch] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  // Nombre de lo recién dado de alta mientras el catálogo lo trae.
  const [createdNames, setCreatedNames] = useState<Record<string, string>>({});

  const active = products.filter((product) => !product.archivedAt);
  const byId = new Map(active.map((product) => [product.id, product]));
  const query = search.trim();
  const matches = query
    ? active
        .filter(
          (product) =>
            product.barcodes.includes(query) ||
            matchesSearch(query, [productDisplayName(product), product.category]),
        )
        // Lo escaneado (código exacto) primero: Enter lo agrega aunque el nombre de otro coincida.
        .sort((a, b) => Number(b.barcodes.includes(query)) - Number(a.barcodes.includes(query)))
        .slice(0, 8)
    : [];
  const pieces = drafts.reduce((sum, draft) => sum + draftPieces(draft), 0);

  function handleOpenChange(next: boolean) {
    if (next) {
      const initial = initialProductId ? byId.get(initialProductId) : undefined;
      setDrafts(initial ? [draftFor(initial, avgCostCents[initial.id], house)] : []);
      setSearch("");
      setNotes("");
    }
    if (!next) {
      setCameraOpen(false);
      // Abierto por URL no pasa por la rama de arriba: que el siguiente empiece limpio.
      setDrafts([]);
      setSearch("");
      setNotes("");
    }
    setOpen(next);
  }

  function add(product: Pick<Product, "id" | "serialized">, entry?: CreatedProduct["entry"]) {
    setDrafts((current) => {
      if (current.some((draft) => draft.productId === product.id && !product.serialized)) {
        return current;
      }
      const draft = draftFor(product, avgCostCents[product.id], house);
      // Lo que se escribió al darlo de alta (pedido de Charly): cae ya con costo y piezas.
      if (entry?.unitCostCents !== null && entry?.unitCostCents !== undefined) {
        draft.cost = centsToInput(entry.unitCostCents);
      }
      if (entry?.qty) draft.qty = String(entry.qty);
      return [...current, draft];
    });
    setSearch("");
  }

  /**
   * Lo que lee la cámara: si el código es de un producto lo agrega (otra lectura del mismo producto
   * por cantidad suma una pieza); si no, lo deja en la búsqueda para darlo de alta.
   */
  function handleCameraScan(code: string) {
    const product = active.find((candidate) => candidate.barcodes.includes(code));
    if (!product) {
      setCameraOpen(false);
      setSearch(code);
      toast.info(`Ningún producto tiene el código ${code}`, {
        description: onCreateProduct ? "Puedes darlo de alta desde la búsqueda." : undefined,
      });
      return;
    }
    setDrafts((current) => {
      const existing = product.serialized
        ? undefined
        : current.find((draft) => draft.productId === product.id);
      if (!existing) return [...current, draftFor(product, avgCostCents[product.id], house)];
      return current.map((draft) =>
        draft.key === existing.key
          ? { ...draft, qty: String((Number(draft.qty) || 0) + 1) }
          : draft,
      );
    });
    toast.success(productDisplayName(product), { duration: 1500 });
  }

  function createProduct() {
    onCreateProduct?.(query, (productId, saved) => {
      setCreatedNames((current) => ({ ...current, [productId]: saved.name }));
      add({ id: productId, serialized: saved.serialized }, saved.entry);
    });
  }

  function patch(key: string, fields: Partial<EntryDraft>) {
    setDrafts((current) =>
      current.map((draft) => (draft.key === key ? { ...draft, ...fields } : draft)),
    );
  }

  async function submit() {
    const { lines, error } = draftsToLines(drafts, (id) => byId.get(id)?.name ?? "el producto");
    if (error) {
      toast.error(error);
      return;
    }
    setBusy(true);
    try {
      const result = await createInventoryEntry({ workspaceId, lines, notes: notes.trim() });
      toast.success(`Entraron ${result.pieces} piezas a la bodega principal`, {
        description: [`Folio ${result.folio}`, ...result.warnings].join(" · "),
      });
      setOpen(false);
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : "No se pudo dar la entrada");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange} repositionInputs={false}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Meter mercancía</DialogTitle>
          <DialogDescription>
            Lo que ya tienes, sin orden de compra. Entra a la principal, lista para vender.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== "Enter" || !query) return;
                  event.preventDefault();
                  // Escaneado y no existe: abre el alta con el código ya puesto (Fase 28).
                  if (matches[0]) add(matches[0]);
                  else if (onCreateProduct) createProduct();
                }}
                placeholder="Busca por nombre o escanea el código"
                autoFocus
                className="pl-9"
                aria-label="Buscar producto"
              />
              {query && (matches.length > 0 || onCreateProduct) && (
                <ul className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-lg border border-border bg-popover shadow-lg">
                  {matches.map((product) => (
                    <li key={product.id}>
                      <button
                        type="button"
                        onClick={() => add(product)}
                        className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-muted"
                      >
                        <span className="truncate text-foreground">
                          {productDisplayName(product)}
                        </span>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {product.serialized ? "Por unidad" : "Cantidad"}
                        </span>
                      </button>
                    </li>
                  ))}
                  {onCreateProduct && (
                    <li className="border-t border-border">
                      <button
                        type="button"
                        onClick={createProduct}
                        className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-primary-text hover:bg-muted"
                      >
                        <Plus className="size-4" aria-hidden />
                        <span className="truncate">
                          {matches.length === 0 ? "No existe: " : ""}dar de alta “{query}”
                        </span>
                      </button>
                    </li>
                  )}
                </ul>
              )}
            </div>
            <Button
              type="button"
              variant={cameraOpen ? "default" : "outline"}
              onClick={() => setCameraOpen((current) => !current)}
              aria-label={cameraOpen ? "Cerrar cámara" : "Escanear con la cámara"}
            >
              <Camera />
              {cameraOpen ? "Cerrar" : "Escanear"}
            </Button>
          </div>
          {cameraOpen && (
            <CameraScanner
              onScan={handleCameraScan}
              onClose={() => setCameraOpen(false)}
              onDenied={(message) => {
                toast.error(message, { duration: 10_000 });
                setCameraOpen(false);
              }}
            />
          )}

          {drafts.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              Escanea o escribe el producto. Si no existe, lo das de alta aquí mismo.
            </p>
          ) : (
            <ul className="flex flex-col gap-3">
              {drafts.map((draft) => {
                const product = byId.get(draft.productId);
                const name = product
                  ? productDisplayName(product)
                  : (createdNames[draft.productId] ?? "Producto");
                const average = avgCostCents[draft.productId] ?? null;
                return (
                  <li
                    key={draft.key}
                    className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-medium text-foreground">{name}</span>
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        aria-label={`Quitar ${name}`}
                        onClick={() =>
                          setDrafts((current) => current.filter((item) => item.key !== draft.key))
                        }
                      >
                        <Trash2 />
                      </Button>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div className="flex flex-col gap-1.5">
                        <Label htmlFor={`${draft.key}-condition`}>Estado</Label>
                        <Select
                          value={draft.condition}
                          onValueChange={(value) =>
                            patch(draft.key, { condition: value as ReceiveCondition })
                          }
                        >
                          <SelectTrigger id={`${draft.key}-condition`} className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {RECEIVE_CONDITIONS.map((condition) => (
                              <SelectItem key={condition} value={condition}>
                                {CONDITION_LABELS[condition]}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      {!draft.serialized && (
                        <div className="flex flex-col gap-1.5">
                          <Label htmlFor={`${draft.key}-qty`}>Cantidad</Label>
                          <Input
                            id={`${draft.key}-qty`}
                            inputMode="numeric"
                            className="font-mono"
                            value={draft.qty}
                            onChange={(event) => patch(draft.key, { qty: event.target.value })}
                          />
                        </div>
                      )}
                      <div className="flex flex-col gap-1.5">
                        <Label htmlFor={`${draft.key}-cost`} className="flex items-center gap-1">
                          Te costó c/u
                          <HelpHint label="Para qué sirve el costo">
                            Lo que pagaste por pieza; sirve para saber cuánto ganas al venderla. Una
                            misma pieza puede costarte distinto en cada compra (se promedia). Si no
                            lo sabes, pon un estimado: vacío cuenta como $0.
                          </HelpHint>
                        </Label>
                        <Input
                          id={`${draft.key}-cost`}
                          inputMode="decimal"
                          className="font-mono"
                          placeholder="0.00"
                          aria-describedby={`${draft.key}-cost-help`}
                          value={draft.cost}
                          onChange={(event) => patch(draft.key, { cost: event.target.value })}
                        />
                        <span
                          id={`${draft.key}-cost-help`}
                          className="text-xs text-muted-foreground"
                        >
                          {average !== null ? (
                            <>
                              Hoy le promedias{" "}
                              <span className="font-mono">{formatCents(average)}</span>
                            </>
                          ) : (
                            "Lo que pagaste, no el de venta"
                          )}
                        </span>
                      </div>
                    </div>
                    {draft.serialized && (
                      <div className="flex flex-col gap-1.5">
                        <Label htmlFor={`${draft.key}-serials`}>
                          Números de serie{" "}
                          <span className="font-mono text-muted-foreground">
                            ({draftPieces(draft)})
                          </span>
                        </Label>
                        <Textarea
                          id={`${draft.key}-serials`}
                          rows={3}
                          className="font-mono"
                          placeholder="Uno por renglón (la pistola deja cada uno en su renglón)"
                          value={draft.serials}
                          onChange={(event) => patch(draft.key, { serials: event.target.value })}
                        />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          {drafts.length > 0 && (
            <>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="entry-notes">Nota (opcional)</Label>
                <Input
                  id="entry-notes"
                  maxLength={500}
                  placeholder="Ej. inventario inicial"
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                />
              </div>
            </>
          )}
        </DialogBody>
        <DialogFooter>
          <Button
            type="button"
            onClick={() => void submit()}
            disabled={busy || isOffline || drafts.length === 0}
          >
            {busy ? <Loader2 className="animate-spin" /> : <PackagePlus />}
            Meter al inventario{pieces > 0 && <span className="font-mono">({pieces})</span>}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
