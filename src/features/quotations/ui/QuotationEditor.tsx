"use client";

import {
  AlertTriangle,
  ChevronDown,
  FileCheck2,
  Loader2,
  Plus,
  Save,
  Search,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { CONDITION_LABELS, type Condition } from "@/entities/inventory";
import {
  DEFAULT_VALID_DAYS,
  QUOTABLE_CONDITIONS,
  type Quotation,
  type QuotationInput,
} from "@/entities/quotation";
import {
  appendCondition,
  defaultTerms,
  groupByCategory,
  PDF_CONDITION_CATEGORY_LABELS,
  usePdfConditions,
  usePdfSettings,
} from "@/entities/pdf-settings";
import type { Ticket } from "@/entities/ticket";
import { CustomerPicker } from "@/features/customers";
import { useSellData } from "@/features/sales";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
import { formatCents } from "@/shared/lib/format";
import { centsToInput, parsePesosInput } from "@/shared/lib/money";
import { matchesSearch } from "@/shared/lib/text";
import { Button } from "@/shared/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { Textarea } from "@/shared/ui/textarea";
import { issueQuotation, saveQuotation } from "../api/quotations";
import {
  belowReference,
  editorTotals,
  editorToLines,
  fromQuotation,
  lineQty,
  linePrice,
  newKey,
  type EditorLine,
} from "../model/editor";

/**
 * Editor del borrador (D-8.2): cliente, líneas del catálogo (cualquier producto, haya o no
 * existencia) o libres, descuento con motivo, vigencia y condiciones. "Guardar y emitir" la congela.
 */
export function QuotationEditor({
  quotation,
  ticket = null,
  onSaved,
}: {
  /** Borrador a editar; sin él, uno nuevo. */
  quotation?: Quotation;
  /** Ticket de la tienda que se convierte en cotización (D-12.3): sugiere sus líneas. */
  ticket?: Ticket | null;
  onSaved: (quotationId: string) => void;
}) {
  const { isOffline } = useNetworkStatus();
  const { workspaceId, access, context, customers } = useSellData(true);
  const refOf = (productId: string, condition: Condition) =>
    context.price(productId, condition).refCents;
  const [lines, setLines] = useState<EditorLine[]>(() =>
    quotation
      ? fromQuotation(quotation, refOf)
      : (ticket?.lines ?? []).map((line) => ({
          key: newKey(),
          kind: "product" as const,
          productId: line.productId,
          name: line.name,
          condition: "good" as const,
          qty: String(line.qty),
          price: centsToInput(line.priceCents),
          refPriceCents: null,
        })),
  );
  const [customerId, setCustomerId] = useState<string | null>(quotation?.customerId ?? null);
  const [discount, setDiscount] = useState(
    quotation?.discountCents ? centsToInput(quotation.discountCents) : "",
  );
  const [discountReason, setDiscountReason] = useState(quotation?.discountReason ?? "");
  const [validDays, setValidDays] = useState(String(quotation?.validDays ?? DEFAULT_VALID_DAYS));
  const [terms, setTerms] = useState(quotation?.terms ?? "");
  const [notes, setNotes] = useState(quotation?.notes ?? "");
  const { settings: pdfSettings, isLoading: settingsLoading } = usePdfSettings(workspaceId);
  const { conditions, isLoading: conditionsLoading } = usePdfConditions(workspaceId);
  const savedConditions = conditions.filter((condition) => !condition.archivedAt);
  // Una cotización nueva arranca con la vigencia y las condiciones de "Documentos PDF" en cuanto
  // llegan, salvo que ya se hayan tocado esos campos.
  const [defaultsApplied, setDefaultsApplied] = useState(Boolean(quotation));
  if (!defaultsApplied && !settingsLoading && !conditionsLoading) {
    setDefaultsApplied(true);
    if (validDays === String(DEFAULT_VALID_DAYS)) setValidDays(String(pdfSettings.validDays));
    if (!terms.trim()) setTerms(defaultTerms(conditions));
  }
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState<"save" | "issue" | null>(null);

  const discountInput = parsePesosInput(discount);
  const discountCents = discountInput === null ? 0 : discountInput;
  const totals = editorTotals(lines, Number.isNaN(discountCents) ? 0 : discountCents);
  const payloadLines = editorToLines(lines);
  const days = /^\d+$/.test(validDays.trim()) ? Number(validDays.trim()) : NaN;
  const discountValid =
    !Number.isNaN(discountCents) &&
    discountCents >= 0 &&
    discountCents <= totals.subtotalCents &&
    (discountCents === 0 || discountReason.trim().length > 0);
  const daysValid = days >= 1 && days <= 365;
  const ready = payloadLines !== null && customerId !== null && discountValid && daysValid;

  const results = search.trim()
    ? Object.values(context.productsById)
        .filter((product) => product !== undefined)
        .filter((product) => matchesSearch(search, [product.name, ...product.barcodes]))
        .slice(0, 8)
    : [];

  if (!access.canSell) {
    return (
      <p className="text-sm text-muted-foreground">
        Cotizan admin y ventas de la ubicación activa.
      </p>
    );
  }

  function patch(key: string, fields: Partial<EditorLine>) {
    setLines((current) =>
      current.map((line) => (line.key === key ? ({ ...line, ...fields } as EditorLine) : line)),
    );
  }

  function addProduct(productId: string) {
    const product = context.productsById[productId];
    if (!product) return;
    const condition: Condition = "good";
    if (
      lines.some(
        (line) =>
          line.kind === "product" && line.productId === productId && line.condition === condition,
      )
    ) {
      toast.error(`“${product.name}” ya está; cambia su cantidad o su condición`);
      return;
    }
    const { suggestedCents, refCents } = context.price(productId, condition);
    setLines((current) => [
      ...current,
      {
        key: newKey(),
        kind: "product",
        productId,
        name: product.name,
        condition,
        qty: "1",
        price: centsToInput(suggestedCents),
        refPriceCents: refCents,
      },
    ]);
    setSearch("");
  }

  function input(): QuotationInput | null {
    if (!ready || !payloadLines || !customerId || !access.locationId) return null;
    return {
      locationId: quotation?.locationId ?? access.locationId,
      customerId,
      lines: payloadLines,
      discountCents,
      discountReason: discountReason.trim() || null,
      validDays: days,
      terms: terms.trim() || null,
      notes: notes.trim() || null,
      ...(!quotation && ticket && !ticket.quotationId ? { ticketId: ticket.id } : {}),
    };
  }

  async function submit(andIssue: boolean) {
    const body = input();
    if (!body) return;
    setBusy(andIssue ? "issue" : "save");
    try {
      const result = await saveQuotation(workspaceId, quotation?.id ?? null, body);
      if (andIssue) {
        await issueQuotation(workspaceId, result.quotationId);
        toast.success(`${result.folio} emitida`);
      } else {
        toast.success(`${result.folio} guardada como borrador`);
      }
      onSaved(result.quotationId);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo guardar la cotización");
    } finally {
      setBusy(null);
    }
  }

  const refLabel = access.atMain ? "precio directo" : "precio a punto";

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <CustomerPicker
          id="quotation-customer"
          workspaceId={workspaceId}
          locationId={access.locationId ?? "main"}
          locationName={access.locationName}
          customers={customers}
          value={customerId}
          onChange={setCustomerId}
          allowNone={false}
        />
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap gap-2">
          <div className="relative min-w-56 flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar en el catálogo"
              className="pl-9"
              aria-label="Buscar producto"
            />
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              setLines((current) => [
                ...current,
                { key: newKey(), kind: "free", description: "", qty: "1", price: "" },
              ])
            }
          >
            <Plus />
            Concepto libre
          </Button>
        </div>
        {results.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {results.map((product) => (
              <Button
                key={product.id}
                type="button"
                size="sm"
                variant="outline"
                onClick={() => addProduct(product.id)}
              >
                <Plus />
                {product.name}
              </Button>
            ))}
          </div>
        )}
      </div>

      {lines.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          Busca productos del catálogo o agrega un concepto libre (flete, instalación…).
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {lines.map((line) => {
            const qty = lineQty(line);
            const price = linePrice(line);
            // La referencia se lee en vivo: el catálogo puede cargar después que el borrador.
            const ref =
              line.kind === "product"
                ? context.price(line.productId, line.condition).refCents
                : null;
            return (
              <li
                key={line.key}
                className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  {line.kind === "product" ? (
                    <span className="min-w-0 truncate pt-2 font-medium text-foreground">
                      {line.name}
                    </span>
                  ) : (
                    <Input
                      value={line.description}
                      maxLength={200}
                      placeholder="Concepto (flete, instalación…)"
                      aria-label="Concepto"
                      aria-invalid={!line.description.trim()}
                      onChange={(event) => patch(line.key, { description: event.target.value })}
                    />
                  )}
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label="Quitar"
                    onClick={() =>
                      setLines((current) =>
                        current.filter((candidate) => candidate.key !== line.key),
                      )
                    }
                  >
                    <Trash2 />
                  </Button>
                </div>
                <div className="grid grid-cols-2 items-end gap-2 sm:grid-cols-[1fr_5rem_8rem_auto]">
                  {line.kind === "product" ? (
                    <Select
                      value={line.condition}
                      onValueChange={(next) => {
                        const condition = next as Condition;
                        // Si el precio era el sugerido, sigue a la condición nueva (cada una
                        // tiene el suyo); si alguien lo escribió a mano, se respeta.
                        const before = context.price(line.productId, line.condition);
                        const after = context.price(line.productId, condition);
                        patch(line.key, {
                          condition,
                          ...(line.price === centsToInput(before.suggestedCents)
                            ? { price: centsToInput(after.suggestedCents) }
                            : {}),
                        });
                      }}
                    >
                      <SelectTrigger className="w-full" aria-label={`Condición de ${line.name}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {QUOTABLE_CONDITIONS.map((condition) => (
                          <SelectItem key={condition} value={condition}>
                            {CONDITION_LABELS[condition]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <span className="pb-2 text-xs text-muted-foreground">No mueve inventario</span>
                  )}
                  <Input
                    inputMode="numeric"
                    className="text-center font-mono"
                    aria-label="Piezas"
                    aria-invalid={qty === null}
                    value={line.qty}
                    onChange={(event) => patch(line.key, { qty: event.target.value })}
                  />
                  <Input
                    inputMode="decimal"
                    className="font-mono"
                    placeholder="0.00"
                    aria-label="Precio"
                    aria-invalid={price === null}
                    value={line.price}
                    onChange={(event) => patch(line.key, { price: event.target.value })}
                  />
                  <span className="pb-2 text-right font-mono text-foreground">
                    {formatCents((qty ?? 0) * (price ?? 0))}
                  </span>
                </div>
                {ref !== null && belowReference({ ...line, refPriceCents: ref } as EditorLine) && (
                  <p className="flex items-center gap-1 text-xs text-destructive">
                    <AlertTriangle className="size-3.5" aria-hidden />
                    Por debajo del {refLabel} ({formatCents(ref)}). Puedes seguir.
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {lines.length > 0 && payloadLines === null && (
        <p className="text-xs text-destructive">
          Revisa piezas, precios y conceptos; un producto en la misma condición va una sola vez.
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-[10rem_1fr_8rem]">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="quotation-discount">Descuento</Label>
          <Input
            id="quotation-discount"
            inputMode="decimal"
            className="font-mono"
            placeholder="0.00"
            aria-invalid={!discountValid}
            value={discount}
            onChange={(event) => setDiscount(event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="quotation-discount-reason">Motivo del descuento</Label>
          <Input
            id="quotation-discount-reason"
            maxLength={200}
            placeholder={discountCents > 0 ? "Obligatorio con descuento" : "Sin descuento"}
            aria-invalid={discountCents > 0 && !discountReason.trim()}
            value={discountReason}
            onChange={(event) => setDiscountReason(event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="quotation-days">Vigencia (días)</Label>
          <Input
            id="quotation-days"
            inputMode="numeric"
            className="font-mono"
            aria-invalid={!daysValid}
            value={validDays}
            onChange={(event) => setValidDays(event.target.value)}
          />
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="quotation-terms">Condiciones (van en el PDF)</Label>
            {savedConditions.length > 0 && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" size="xs" variant="ghost">
                    Agregar guardada
                    <ChevronDown />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="max-h-80 max-w-80 overflow-y-auto">
                  {groupByCategory(savedConditions).map((group, index) => (
                    <DropdownMenuGroup key={group.category}>
                      {index > 0 && <DropdownMenuSeparator />}
                      <DropdownMenuLabel className="flex items-center justify-between gap-2">
                        {PDF_CONDITION_CATEGORY_LABELS[group.category]}
                        {group.items.length > 1 && (
                          <button
                            type="button"
                            className="text-xs font-normal text-primary-text hover:underline"
                            onClick={() =>
                              setTerms((current) =>
                                group.items.reduce(
                                  (text, condition) => appendCondition(text, condition),
                                  current,
                                ),
                              )
                            }
                          >
                            Todas
                          </button>
                        )}
                      </DropdownMenuLabel>
                      {group.items.map((condition) => (
                        <DropdownMenuItem
                          key={condition.id}
                          onSelect={() =>
                            setTerms((current) => appendCondition(current, condition))
                          }
                        >
                          <span className="truncate">{condition.title}</span>
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuGroup>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
          <Textarea
            id="quotation-terms"
            value={terms}
            maxLength={2000}
            placeholder="Forma de pago, tiempo de entrega, garantía…"
            onChange={(event) => setTerms(event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="quotation-notes">Nota interna (no sale en el PDF)</Label>
          <Textarea
            id="quotation-notes"
            value={notes}
            maxLength={500}
            onChange={(event) => setNotes(event.target.value)}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <div className="flex flex-col text-sm text-muted-foreground">
          {totals.discountCents > 0 && (
            <span>
              Subtotal{" "}
              <span className="font-mono text-foreground">{formatCents(totals.subtotalCents)}</span>
            </span>
          )}
          <span>
            Total{" "}
            <span className="font-mono text-lg text-foreground">
              {formatCents(totals.totalCents)}
            </span>
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => void submit(false)}
            disabled={busy !== null || isOffline || !ready}
          >
            {busy === "save" ? <Loader2 className="animate-spin" /> : <Save />}
            Guardar borrador
          </Button>
          <Button onClick={() => void submit(true)} disabled={busy !== null || isOffline || !ready}>
            {busy === "issue" ? <Loader2 className="animate-spin" /> : <FileCheck2 />}
            Guardar y emitir
          </Button>
        </div>
      </div>
    </div>
  );
}
