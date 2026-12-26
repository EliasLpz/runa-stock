import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

type NavSectionsState = {
  /** Secciones plegables abiertas a mano (Configuración, D-28.1). */
  open: Record<string, boolean>;
  toggle: (key: string, next: boolean) => void;
};

/** Recuerda si abriste "Configuración" en el menú: plegada por omisión, abierta si la abres. */
export const useNavSectionsStore = create<NavSectionsState>()(
  persist(
    (set) => ({
      open: {},
      toggle: (key, next) => set((state) => ({ open: { ...state.open, [key]: next } })),
    }),
    {
      name: "runa-stock:nav-sections",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ open: state.open }),
    },
  ),
);
