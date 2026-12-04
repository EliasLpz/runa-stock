"use client";

import { toast } from "sonner";
import { formatCents } from "@/shared/lib/format";
import {
  addManyToCart,
  cartDraftTotalCents,
  cartPieces,
  repriceLines,
  type CartTarget,
} from "../model/cart";
import { useQuickCart } from "../model/quick-cart-store";
import { useSellData } from "./useSellData";

/**
 * Mandar al carrito de la venta rápida varios renglones marcados (4-dic-2026). Lee lo de vender
 * sólo mientras haya algo marcado (`enabled`). Cada uno entra con una pieza y su precio sugerido.
 */
export function useBulkAddToCart(enabled: boolean) {
  const { access, context, customers, isLoading } = useSellData(enabled);
  const cart = useQuickCart(access.locationId);
  const preferred =
    access.atMain &&
    Boolean(customers.find((customer) => customer.id === cart.customerId)?.preferred);

  /** Regresa cuántos entraron. */
  function add(targets: CartTarget[]): number {
    const result = addManyToCart(cart.lines, context, targets);
    if (result.added === 0) {
      toast.error(
        result.skipped.length > 0
          ? "Ya no quedan piezas libres de lo marcado (o ya están en el carrito)"
          : "No hay nada que agregar",
      );
      return 0;
    }
    // Lo sugerido se ajusta al cliente y a las piezas, igual que en el cajón (Fase 27).
    const next = repriceLines(result.lines, context, preferred);
    cart.setLines(next);
    toast.success(
      `${result.added} al carrito. Llevas ${cartPieces(next)} pza · ${formatCents(cartDraftTotalCents(next))}`,
      {
        description:
          result.skipped.length > 0
            ? `Sin piezas libres: ${result.skipped.join(", ")}`
            : "En el carrito ajustas piezas y precio.",
        action: { label: "Ver carrito", onClick: () => cart.setOpen(true) },
      },
    );
    return result.added;
  }

  return { ready: enabled && !isLoading && access.canSell, add };
}
