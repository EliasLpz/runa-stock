"use client";

import {
  AlertTriangle,
  Camera,
  ChevronDown,
  FileCheck2,
  Loader2,
  Percent,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { CONDITION_LABELS, useReceiveDefault, type Condition } from "@/entities/inventory";
import { hasCustomerDiscount } from "@/entities/customer";
import {
  DEFAULT_VALID_DAYS,
  discountFromPct,
  discountLabel,
  legacyDiscountPct,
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
import { normalizeBarcode } from "@/entities/product";
import { CustomerPicker } from "@/features/customers";
import { useSellData } from "@/features/sales";
import { CameraScanner } from "@/features/scanner";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
import { formatCents } from "@/shared/lib/format";
import { centsToInput } from "@/shared/lib/money";
import { Button } from "@/shared/ui/button";
import { Combobox } from "@/shared/ui/combobox";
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
import { MoneySummary } from "@/shared/ui/money-summary";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { Textarea } from "@/shared/ui/textarea";
import { issueQuotation, saveQuotation } from "../api/quotations";
import { priceSummary } from "../model/summary";
import {
  belowReference,
  editorShortages,
  editorTotals,
  editorToLines,
  fromQuotation,
  lineQty,
  linePrice,
  newKey,
  repriceEditorLines,
  type EditorLine,
} from "../model/editor";
import { StockShortageNotice } from "./StockShortageNotice";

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
  const { workspaceId, access, context, customers, isLoading } = useSellData(true);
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
          condition: line.condition ?? ("good" as const),
          qty: String(line.qty),
          price: centsToInput(line.priceCents),
          refPriceCents: null,
        })),
  );
  const [customerId, setCustomerId] = useState<string | null>(quotation?.customerId ?? null);
  const [cameraOpen, setCameraOpen] = useState(false);
  // Ajustes 8: el descuento es un porcentaje (como en Runa Forge). Un borrador de antes, guardado
  // en pesos, se abre con el porcentaje equivalente.
  const [discount, setDiscount] = useState(() => {
    const pct = quotation ? legacyDiscountPct(quotation) : 0;
    return pct > 0 ? String(pct) : "";
  });
  const [discountReason, setDiscountReason] = useState(quotation?.discountReason ?? "");
  const [validDays, setValidDays] = useState(String(quotation?.validDays ?? DEFAULT_VALID_DAYS));
  const [terms, setTerms] = useState(quotation?.terms ?? "");
  const [notes, setNotes] = useState(quotation?.notes ?? "");
  const { settings: pdfSettings, isLoading: settingsLoading } = usePdfSettings(workspaceId);
  // Lo que se agrega se propone en la calidad con la que trabaja la bodega (Fase 26).
  const house = useReceiveDefault(workspaceId);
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
  const [busy, setBusy] = useState<"save" | "issue" | null>(null);

  const discountPct = parseDiscountPct(discount);
  const pct = discountPct ?? 0;
  const subtotal = editorTotals(lines, 0).subtotalCents;
  const totals = editorTotals(lines, discountFromPct(subtotal, pct));
  const payloadLines = editorToLines(lines);
  const days = /^\d+$/.test(validDays.trim()) ? Number(validDays.trim()) : NaN;
  const discountValid = discountPct !== null && (pct === 0 || discountReason.trim().length > 0);
  // El trato que este cliente ya tiene (FIX-1204 de Runa Forge): se enseña y se ofrece, no se
  // aplica solo — un descuento que nadie decidió es un descuento regalado.
  const customer = customers.find((candidate) => candidate.id === customerId) ?? null;
  // Cliente preferente (Fase 27): en la principal se le sugiere el precio preferente.
  const preferredOf = (id: string | null) =>
    access.atMain && Boolean(customers.find((candidate) => candidate.id === id)?.preferred);
  const preferred = preferredOf(customerId);
  const reprice = (next: EditorLine[], forPreferred = preferred) =>
    repriceEditorLines(next, context.price, forPreferred);
  function chooseCustomer(id: string | null) {
    setCustomerId(id);
    setLines((current) => reprice(current, preferredOf(id)));
  }
  const recommended = customer && hasCustomerDiscount(customer) ? customer : null;
  // Costo de lo cotizado (sólo quien lo puede ver): el de hoy, porque la cotización no lo congela.
  const cost = (() => {
    let cents = 0;
    let known = 0;
    let products = 0;
    for (const line of lines) {
      if (line.kind !== "product") continue;
      products += 1;
      const unit = context.price(line.productId, line.condition).costCents;
      if (unit == null) continue;
      cents += unit * (lineQty(line) ?? 0);
      known += 1;
    }
    return known === 0 ? null : { cents, complete: known === products };
  })();
  const summary = priceSummary({
    ...totals,
    discountLabel: discountLabel({
      discountPct: pct,
      discountReason: discountReason.trim() || null,
    }),
    // Un borrador toma la tasa vigente; al guardarse, el servidor la congela.
    taxPct: pdfSettings.taxPct,
    cost,
  });
  // Se cotiza haya o no existencia (D-8.2), pero se avisa desde aquí si no alcanza en la ubicación
  // (sólo informativo); al aprobar vuelve a salir el aviso, ya con la venta enfrente.
  const shortages = isLoading
    ? []
    : editorShortages(lines, (productId, condition) =>
        context.productsById[productId]?.serialized
          ? context.units.filter(
              (unit) => unit.productId === productId && unit.condition === condition,
            ).length
          : (context.stock.find((row) => row.productId === productId && row.condition === condition)
              ?.qty ?? 0),
      );
  const daysValid = days >= 1 && days <= 365;
  const ready = payloadLines !== null && customerId !== null && discountValid && daysValid;

  const productOptions = Object.values(context.productsById).flatMap((product) => {
    if (!product) return [];
    const suggested = context.price(product.id, house).suggestedCents;
    return [
      {
        value: product.id,
        label: product.name,
        description: suggested !== null ? `Sugerido ${formatCents(suggested)}` : null,
        keywords: product.barcodes,
      },
    ];
  });

  if (!access.canSell) {
    return (
      <p className="text-sm text-muted-foreground">
        Cotizan admin y ventas de la ubicación activa.
      </p>
    );
  }

  function patch(key: string, fields: Partial<EditorLine>) {
    // Cada cambio vuelve a sugerir el precio de lo que nadie tocó (mayoreo por piezas, Fase 27).
    setLines((current) =>
      reprice(
        current.map((line) => (line.key === key ? ({ ...line, ...fields } as EditorLine) : line)),
      ),
    );
  }

  function addProduct(productId: string) {
    const product = context.productsById[productId];
    if (!product) return;
    const condition: Condition = house;
    if (
      lines.some(
        (line) =>
          line.kind === "product" && line.productId === productId && line.condition === condition,
      )
    ) {
      toast.error(`“${product.name}” ya está; cambia su cantidad o su condición`);
      return;
    }
    const { suggestedCents, refCents, tier } = context.price(productId, condition, {
      qty: 1,
      preferred,
    });
    const price = centsToInput(suggestedCents);
    setLines((current) => [
      ...current,
      {
        key: newKey(),
        kind: "product",
        productId,
        name: product.name,
        condition,
        qty: "1",
        price,
        autoPrice: price,
        tier,
        refPriceCents: refCents,
      },
    ]);
  }

  /** Cámara (2-dic-2026): el código leído agrega su producto, como elegirlo en la lista. */
  function addByCode(raw: string) {
    const code = normalizeBarcode(raw) ?? raw.trim();
    const product = Object.values(context.productsById).find((item) =>
      item?.barcodes.includes(code),
    );
    if (!product) {
      toast.error(`Ningún producto del catálogo tiene el código ${code}`);
      return;
    }
    addProduct(product.id);
  }

  function input(): QuotationInput | null {
    if (!ready || !payloadLines || !customerId || !access.locationId) return null;
    return {
      locationId: quotation?.locationId ?? access.locationId,
      customerId,
      lines: payloadLines,
      discountPct: pct,
      discountReason: discountReason.trim() || null,
      validDays: days,
      terms: terms.trim() || null,
      notes: notes.trim() || null,
      ...(!quotation && ticket && !ticket.quotationId && !ticket.saleId
        ? { ticketId: ticket.id }
        : {}),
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

  const refLabel = access.atMain
    ? "precio más bajo que pusiste (preferente o mayoreo)"
    : "precio a punto";

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex min-w-0 flex-col gap-5">
        <div className="flex flex-col gap-1.5">
          <CustomerPicker
            id="quotation-customer"
            workspaceId={workspaceId}
            locationId={access.locationId ?? "main"}
            locationName={access.locationName}
            customers={customers}
            value={customerId}
            onChange={chooseCustomer}
            allowNone={false}
            hideDiscount
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <Combobox
            value={null}
            onChange={(productId) => productId && addProduct(productId)}
            options={productOptions}
            icon={<Plus className="text-muted-foreground" />}
            placeholder="Agregar producto del catálogo"
            searchPlaceholder="Nombre, marca, modelo o código"
            emptyText="Ningún producto con eso"
            aria-label="Agregar producto"
            className="h-9 min-w-56 flex-1"
          />
          <Button
            type="button"
            variant={cameraOpen ? "default" : "outline"}
            onClick={() => setCameraOpen((open) => !open)}
            aria-label={cameraOpen ? "Cerrar cámara" : "Escanear con la cámara"}
          >
            <Camera />
            {cameraOpen ? "Cerrar" : "Escanear"}
          </Button>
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
        {cameraOpen && (
          <CameraScanner
            onScan={(code) => {
              setCameraOpen(false);
              addByCode(code);
            }}
            onClose={() => setCameraOpen(false)}
            onDenied={(message) => {
              setCameraOpen(false);
              toast.error(message, { duration: 10_000 });
            }}
          />
        )}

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
                          // tiene el suyo); si alguien lo escribió a mano, se respeta. Un borrador
                          // de antes no sabe cuál fue el sugerido: se compara con el de hoy.
                          const before = context.price(line.productId, line.condition, {
                            qty: lineQty(line) ?? 1,
                            preferred,
                          });
                          const auto =
                            line.autoPrice ??
                            (line.price === centsToInput(before.suggestedCents)
                              ? line.price
                              : undefined);
                          patch(line.key, { condition, autoPrice: auto });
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
                      <span className="pb-2 text-xs text-muted-foreground">
                        No mueve inventario
                      </span>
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
                    {line.kind === "product" &&
                      line.price === line.autoPrice &&
                      line.tier &&
                      line.tier !== "base" && (
                        <p className="col-span-full text-xs text-primary-text">
                          {line.tier === "wholesale" ? "Precio de mayoreo" : "Precio preferente"}
                        </p>
                      )}
                  </div>
                  {ref !== null &&
                    belowReference({ ...line, refPriceCents: ref } as EditorLine) && (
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

        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_8rem]">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="quotation-discount" className="flex items-center gap-1.5">
              <Percent className="size-3.5 text-muted-foreground" aria-hidden />
              Descuento
            </Label>
            <div className="flex gap-2">
              <div className="relative w-24 shrink-0">
                <Input
                  id="quotation-discount"
                  inputMode="decimal"
                  className="pr-7 font-mono"
                  placeholder="0"
                  aria-invalid={discountPct === null}
                  value={discount}
                  onChange={(event) => setDiscount(event.target.value)}
                />
                <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">
                  %
                </span>
              </div>
              <Input
                id="quotation-discount-reason"
                maxLength={200}
                aria-label="Motivo del descuento"
                placeholder={pct > 0 ? "Motivo (obligatorio)" : "Motivo: familia, lealtad, promo…"}
                aria-invalid={pct > 0 && !discountReason.trim()}
                value={discountReason}
                onChange={(event) => setDiscountReason(event.target.value)}
              />
            </div>
            {discountPct === null && (
              <p className="text-xs text-destructive">De 0 a 100, hasta dos decimales.</p>
            )}
            {recommended && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/30 bg-primary/10 px-3 py-2">
                <span className="text-xs text-foreground">
                  <span className="font-mono text-primary-text">{recommended.discountPct}%</span>{" "}
                  acordado con este cliente
                  {recommended.discountReason ? ` · ${recommended.discountReason}` : ""}
                </span>
                {pct !== recommended.discountPct && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setDiscount(String(recommended.discountPct));
                      setDiscountReason(recommended.discountReason || "Cliente frecuente");
                    }}
                  >
                    Aplicar descuento
                  </Button>
                )}
              </div>
            )}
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
      </div>

      {/* El resumen se queda a la vista (Runa Forge): `top-20` libra la barra superior pegajosa. */}
      <aside className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 lg:sticky lg:top-20 lg:self-start">
        <h2 className="text-sm font-medium text-foreground">Resumen</h2>
        <StockShortageNotice shortages={shortages} locationName={access.locationName} />
        <MoneySummary {...summary} />
        <div className="flex flex-col gap-2">
          <Button onClick={() => void submit(true)} disabled={busy !== null || isOffline || !ready}>
            {busy === "issue" ? <Loader2 className="animate-spin" /> : <FileCheck2 />}
            Guardar y emitir
          </Button>
          <Button
            variant="outline"
            onClick={() => void submit(false)}
            disabled={busy !== null || isOffline || !ready}
          >
            {busy === "save" ? <Loader2 className="animate-spin" /> : <Save />}
            Guardar borrador
          </Button>
        </div>
      </aside>
    </div>
  );
}

/** "10", "12.5", "" (= 0). `null` si no es un porcentaje de 0 a 100 con hasta dos decimales. */
function parseDiscountPct(value: string): number | null {
  const trimmed = value.trim().replace(",", ".");
  if (trimmed === "") return 0;
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(trimmed)) return null;
  const pct = Number(trimmed);
  return pct <= 100 ? pct : null;
}
