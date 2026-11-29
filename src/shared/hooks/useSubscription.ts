"use client";

import { useEffect, useRef, useState } from "react";
import { logger } from "@/shared/lib/logger";

type SubscriptionState<T> = { key: string; data: T; isLoading: false; error: Error | null };

/**
 * Suscripción en tiempo real atada a una llave (patrón de `useBranches`). Con `key === null` no
 * se suscribe (la cuenta no puede leer eso) y devuelve `empty`. Al cambiar la llave vuelve a
 * `isLoading` sin pintar datos de la llave anterior. `subscribe` puede cambiar de identidad en cada
 * render: sólo la llave decide cuándo se reabre el listener.
 */
export function useSubscription<T>(
  key: string | null,
  subscribe: (onChange: (data: T) => void, onError: (error: Error) => void) => () => void,
  empty: T,
  context: string,
): { data: T; isLoading: boolean; error: Error | null } {
  const [state, setState] = useState<SubscriptionState<T> | null>(null);
  const subscribeRef = useRef(subscribe);

  useEffect(() => {
    subscribeRef.current = subscribe;
  });

  useEffect(() => {
    if (key === null) return;
    return subscribeRef.current(
      (data) => setState({ key, data, isLoading: false, error: null }),
      (error) => {
        logger.firestoreError(context, error, { path: key });
        setState({ key, data: empty, isLoading: false, error });
      },
    );
    // `empty` y `context` son constantes del llamador.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (key === null) return { data: empty, isLoading: false, error: null };
  if (state?.key !== key) return { data: empty, isLoading: true, error: null };
  return state;
}
