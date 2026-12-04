import { create } from "zustand";

/**
 * Cuánto suben los botones flotantes (venta rápida) para dejarle el piso a una barra de abajo,
 * como la de lo marcado (4-dic-2026, Elias: "que la barra quede hasta abajo y el de venta rápida
 * arriba"). En píxeles; 0 sin barra.
 */
export const useFloatingLift = create<{ lift: number; setLift: (lift: number) => void }>((set) => ({
  lift: 0,
  setLift: (lift) => set({ lift }),
}));
