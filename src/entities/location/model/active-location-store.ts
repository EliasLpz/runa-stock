import { create } from "zustand";
import type { LocationId, LocationRole } from "./location";

/** Ubicación a la que la cuenta tiene acceso, con su rol ahí. */
export type LocationOption = {
  locationId: LocationId;
  name: string;
  role: LocationRole;
};

type ActiveLocationState = {
  workspaceId: string | null;
  options: LocationOption[];
  locationId: LocationId | null;
  setOptions: (
    workspaceId: string,
    options: LocationOption[],
    preferred: LocationId | null,
  ) => void;
  setLocation: (locationId: LocationId) => void;
  reset: () => void;
};

function storageKey(workspaceId: string): string {
  return `rs:activeLocation:${workspaceId}`;
}

function readStored(workspaceId: string): string | null {
  try {
    return window.localStorage.getItem(storageKey(workspaceId));
  } catch {
    return null;
  }
}

/**
 * Ubicación activa (D-2.3): la UI trabaja sobre una a la vez, persistida por bodega en
 * localStorage. La publica `LocationProvider` (widgets/app-layout) con las ubicaciones a las que
 * la cuenta tiene acceso; si la guardada ya no es válida, cae a la primera.
 */
export const useActiveLocationStore = create<ActiveLocationState>((set, get) => ({
  workspaceId: null,
  options: [],
  locationId: null,
  setOptions: (workspaceId, options, preferred) => {
    const stored = preferred ?? readStored(workspaceId);
    const current = get().workspaceId === workspaceId ? get().locationId : null;
    const pick =
      [current, stored].find((id) => id && options.some((option) => option.locationId === id)) ??
      options[0]?.locationId ??
      null;
    set({ workspaceId, options, locationId: pick });
  },
  setLocation: (locationId) => {
    const { workspaceId, options } = get();
    if (!workspaceId || !options.some((option) => option.locationId === locationId)) return;
    try {
      window.localStorage.setItem(storageKey(workspaceId), locationId);
    } catch {
      // Sin almacenamiento sólo se pierde la preferencia.
    }
    set({ locationId });
  },
  reset: () => set({ workspaceId: null, options: [], locationId: null }),
}));

/** Ubicación activa y rol ahí. Sólo dentro del panel (lo garantiza `LocationProvider`). */
export function useActiveLocation() {
  const locationId = useActiveLocationStore((state) => state.locationId);
  const options = useActiveLocationStore((state) => state.options);
  const setLocation = useActiveLocationStore((state) => state.setLocation);
  const active = options.find((option) => option.locationId === locationId) ?? null;
  return {
    locationId,
    role: active?.role ?? null,
    name: active?.name ?? null,
    options,
    setLocation,
  };
}
