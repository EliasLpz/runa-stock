"use client";

import { Minus, Plus, ShoppingCart } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { CONDITION_LABELS, ConditionBadge, type Condition } from "@/entities/inventory";
import { formatCents } from "@/shared/lib/format";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Checkbox } from "@/shared/ui/checkbox";
import { Input } from "@/shared/ui/input";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/responsive-dialog";
import { Skeleton } from "@/shared/ui/skeleton";
import { useSellData } from "../lib/useSellData";
import {
  addToCart,
  availableQty,
  availableUnits,
  cartDraftTotalCents,
  cartPieces,
  lineKey,
  repriceLines,
  type PriceChoice,
} from "../model/cart";
import { useQuickCart } from "../model/quick-cart-store";

export type AddToCartTarget = { productId: string; condition: Condition };

/**
 * Agregar al carrito de la venta rápida desde Existencias o Inventario (4-dic-2026, pedido de
 * Charly: "ir sumando cuánto lleva"). Enseña los precios del producto en la ubicación activa y deja
 * escoger cuál darle: el suyo de Existencias, público y, en la principal, preferente y mayoreo
 * (D-27.5: en los puntos no hay). Sin escoger, va el sugerido de siempre. Cada ubicación vende lo
 * suyo: sólo se agrega lo de la ubicación activa.
 */
export function AddToCartDialog({
  target,
  onClose,
}: {
  target: AddToCartTarget | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        {target && (
          <AddToCartBody
            key={`${target.productId}|${target.condition}`}
            target={target}
            onClose={onClose}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function AddToCartBody({ target, onClose }: { target: AddToCartTarget; onClose: () => void }) {
  const { access, context, customers, isLoading } = useSellData(true);
  const cart = useQuickCart(access.locationId);
  const { productId, condition } = target;
  const product = context.productsById[productId];
  const options = context.priceOptions?.(productId, condition) ?? [];
  const preferred =
    access.atMain &&
    Boolean(customers.find((customer) => customer.id === cart.customerId)?.preferred);
  const inCart = cart.lines.find((line) => line.key === lineKey(productId, condition));
  const units = availableUnits(context, productId, condition).filter(
    (unit) => !inCart?.unitIds.includes(unit.id),
  );
  const left = product?.serialized
    ? units.length
    : availableQty(context, productId, condition) - (inCart ? Number(inCart.qty) || 0 : 0);
  const [qty, setQty] = useState("1");
  const [unitIds, setUnitIds] = useState<string[]>([]);
  const [choice, setChoice] = useState<PriceChoice | "auto">("auto");
  const pieces = product?.serialized ? unitIds.length : Number(qty) || 0;
  const suggested = context.price(productId, condition, { qty: Math.max(pieces, 1), preferred });
  const unitCents =
    choice === "auto"
      ? suggested.suggestedCents
      : (options.find((option) => option.choice === choice)?.cents ?? null);
  const cost = suggested.costCents ?? null;
  const wholesaleMin = options.find((option) => option.choice === "wholesale")?.minQty ?? null;

  function add() {
    const result = addToCart(cart.lines, context, {
      productId,
      condition,
      qty: Number(qty),
      unitIds,
      choice,
    });
    if (result.error) {
      toast.error(result.error);
      return;
    }
    // Mismo cálculo que en el cajón: lo sugerido se ajusta al cliente y a las piezas (Fase 27).
    const next = repriceLines(result.lines, context, preferred);
    cart.setLines(next);
    toast.success(
      `Al carrito. Llevas ${cartPieces(next)} pza · ${formatCents(cartDraftTotalCents(next))}`,
      { action: { label: "Ver carrito", onClick: () => cart.setOpen(true) } },
    );
    onClose();
  }

  if (!access.canSell) {
    return (
      <DialogHeader>
        <DialogTitle>Sin permiso para vender aquí</DialogTitle>
        <DialogDescription>Sólo quien vende en esta ubicación arma el carrito.</DialogDescription>
      </DialogHeader>
    );
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{product?.name ?? "Producto"}</DialogTitle>
        <DialogDescription className="flex flex-wrap items-center gap-1.5">
          <ConditionBadge condition={condition} />
          <span>
            {access.locationName} · quedan <span className="font-mono">{Math.max(left, 0)}</span>
            {inCart && " sin contar lo del carrito"}
          </span>
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        {isLoading ? (
          <Skeleton className="h-40 w-full" />
        ) : !product ? (
          <p className="text-sm text-muted-foreground">Ese producto ya no se vende.</p>
        ) : (
          <>
            <fieldset role="radiogroup" className="flex flex-col gap-2">
              <legend className="mb-2 text-sm font-medium text-foreground">¿A qué precio?</legend>
              <PriceOptionButton
                selected={choice === "auto"}
                onSelect={() => setChoice("auto")}
                label="Sugerido"
                cents={suggested.suggestedCents}
                hint={
                  suggested.tier === "wholesale"
                    ? "Va el de mayoreo por las piezas"
                    : suggested.tier === "preferred"
                      ? "Va el preferente por el cliente del carrito"
                      : "Cambia solo con el cliente y las piezas"
                }
              />
              {options.map((option) => (
                <PriceOptionButton
                  key={option.choice}
                  selected={choice === option.choice}
                  onSelect={() => setChoice(option.choice)}
                  label={option.label}
                  cents={option.cents}
                  hint={
                    option.minQty != null
                      ? `Desde ${option.minQty} piezas`
                      : option.choice === "location"
                        ? `Lo pusiste en Existencias (${CONDITION_LABELS[condition].toLowerCase()})`
                        : option.choice === "preferred"
                          ? "Para clientes preferentes"
                          : undefined
                  }
                />
              ))}
              {options.length === 0 && (
                <p className="text-xs text-muted-foreground">
                  Este producto no tiene precios todavía: lo escribes en el carrito.
                </p>
              )}
            </fieldset>

            {product.serialized ? (
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-2 text-sm font-medium text-foreground">
                  ¿Qué series se lleva?
                </legend>
                {units.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    Ya no hay series libres de esta calidad aquí.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {units.map((unit) => (
                      <label
                        key={unit.id}
                        className="flex items-center gap-2 rounded-lg border border-border px-2 py-1 text-sm"
                      >
                        <Checkbox
                          checked={unitIds.includes(unit.id)}
                          onCheckedChange={(checked) =>
                            setUnitIds((current) =>
                              checked === true
                                ? [...current, unit.id]
                                : current.filter((id) => id !== unit.id),
                            )
                          }
                        />
                        <span className="font-mono">{unit.serial}</span>
                      </label>
                    ))}
                  </div>
                )}
              </fieldset>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-medium text-foreground">Piezas</span>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    aria-label="Una menos"
                    onClick={() => setQty(String(Math.max(1, (Number(qty) || 1) - 1)))}
                  >
                    <Minus />
                  </Button>
                  <Input
                    inputMode="numeric"
                    className="w-16 text-center font-mono"
                    aria-label="Piezas"
                    value={qty}
                    onChange={(event) => setQty(event.target.value)}
                  />
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    aria-label="Una más"
                    disabled={(Number(qty) || 0) >= left}
                    onClick={() => setQty(String((Number(qty) || 0) + 1))}
                  >
                    <Plus />
                  </Button>
                </div>
              </div>
            )}

            {choice === "wholesale" && wholesaleMin !== null && pieces < wholesaleMin && (
              <p className="text-xs text-muted-foreground">
                El mayoreo es desde <span className="font-mono">{wholesaleMin}</span> piezas. Puedes
                darlo igual.
              </p>
            )}
            <div className="flex items-baseline justify-between gap-2 border-t border-border pt-3">
              <span className="text-sm text-muted-foreground">
                {cost !== null && unitCents !== null ? (
                  <>
                    {unitCents < cost ? "Pierdes" : "Ganas"}{" "}
                    <span className="font-mono">{formatCents(Math.abs(unitCents - cost))}</span> c/u
                  </>
                ) : (
                  "Subtotal"
                )}
              </span>
              <span className="font-mono text-lg text-foreground">
                {unitCents !== null ? formatCents(unitCents * pieces) : "—"}
              </span>
            </div>
          </>
        )}
      </DialogBody>
      <DialogFooter>
        {cart.lines.length > 0 && (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              onClose();
              cart.setOpen(true);
            }}
          >
            Ver carrito ·{" "}
            <span className="font-mono">{formatCents(cartDraftTotalCents(cart.lines))}</span>
          </Button>
        )}
        <Button type="button" disabled={isLoading || !product || left < 1} onClick={add}>
          <ShoppingCart />
          Agregar al carrito
        </Button>
      </DialogFooter>
    </>
  );
}

function PriceOptionButton({
  selected,
  onSelect,
  label,
  cents,
  hint,
}: {
  selected: boolean;
  onSelect: () => void;
  label: string;
  cents: number | null;
  hint?: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        "flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        selected ? "border-primary bg-primary/10" : "border-border bg-card hover:bg-muted",
      )}
    >
      <span className="flex min-w-0 flex-col">
        <span className="text-sm font-medium text-foreground">{label}</span>
        {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
      </span>
      <span className="font-mono text-foreground">{cents !== null ? formatCents(cents) : "—"}</span>
    </button>
  );
}
