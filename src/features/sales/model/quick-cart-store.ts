import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { useCurrentUserId, useCurrentWorkspaceId } from "@/entities/session";
import type { CartLine } from "./cart";

type Cart = { lines: CartLine[]; customerId: string | null };

type QuickCartState = Cart & {
  /** De qué cuenta, bodega y ubicación es el carrito: al cambiar cualquiera empieza de cero. */
  owner: string | null;
  /** Cuándo se tocó por última vez (un carrito olvidado no revive al día siguiente). */
  touchedAt: number;
  open: boolean;
  setOpen: (open: boolean) => void;
  update: (owner: string, change: (current: Cart) => Partial<Cart>) => void;
  clear: () => void;
};

const EMPTY: CartLine[] = [];
/** Un carrito sin tocar en 12 horas ya no se recupera. */
export const QUICK_CART_TTL_MS = 12 * 60 * 60 * 1000;

/**
 * Carrito de la venta rápida (4-dic-2026, pedido de Charly): antes vivía dentro del cajón y sólo
 * se llenaba ahí; ahora también desde Existencias e Inventario ("ir sumando cuánto lleva"). Es de
 * la ubicación activa (cada una vende lo suyo). Se guarda en el navegador para que no se pierda si
 * el teléfono recarga la app al volver de otra; no es una cola offline (D-4): cobrar sigue
 * pidiendo conexión y el servidor revisa existencias y precios.
 */
export const useQuickCartStore = create<QuickCartState>()(
  persist(
    (set) => ({
      owner: null,
      lines: EMPTY,
      customerId: null,
      touchedAt: 0,
      open: false,
      setOpen: (open) => set({ open }),
      update: (owner, change) =>
        set((state) => {
          const current: Cart =
            state.owner === owner
              ? { lines: state.lines, customerId: state.customerId }
              : { lines: EMPTY, customerId: null };
          return { ...current, ...change(current), owner, touchedAt: Date.now() };
        }),
      clear: () => set({ lines: EMPTY, customerId: null, touchedAt: Date.now() }),
    }),
    {
      name: "runa-stock:quick-cart",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: ({ owner, lines, customerId, touchedAt }) => ({
        owner,
        lines,
        customerId,
        touchedAt,
      }),
      merge: (persisted, current) => {
        const saved = persisted as Partial<QuickCartState> | undefined;
        if (!saved || Date.now() - (saved.touchedAt ?? 0) > QUICK_CART_TTL_MS) return current;
        return { ...current, ...saved };
      },
      // Se recupera después de montar (QuickSaleButton): así el servidor y el primer render del
      // cliente coinciden.
      skipHydration: true,
    },
  ),
);

/** El carrito de la ubicación activa (vacío si el guardado es de otra cuenta, bodega o ubicación). */
export function useQuickCart(locationId: string | null) {
  const uid = useCurrentUserId();
  const workspaceId = useCurrentWorkspaceId();
  const state = useQuickCartStore();
  const owner =
    uid && workspaceId && locationId !== null ? `${uid}|${workspaceId}|${locationId}` : null;
  const same = owner !== null && state.owner === owner;
  const lines = same ? state.lines : EMPTY;
  const customerId = same ? state.customerId : null;
  return {
    lines,
    customerId,
    open: state.open,
    setOpen: state.setOpen,
    setLines(next: CartLine[] | ((current: CartLine[]) => CartLine[])) {
      if (owner === null) return;
      state.update(owner, (current) => ({
        lines: typeof next === "function" ? next(current.lines) : next,
      }));
    },
    setCustomerId(id: string | null) {
      if (owner === null) return;
      state.update(owner, () => ({ customerId: id }));
    },
    clear: state.clear,
  };
}

/** Abre la venta rápida desde otro lado (Inicio, "Ir a…"; Fase 28): el mismo cajón que el botón
 * flotante. */
export function openQuickSale() {
  useQuickCartStore.getState().setOpen(true);
}
