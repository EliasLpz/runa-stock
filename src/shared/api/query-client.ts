import { QueryCache, QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { isPermissionDeniedError } from "@/shared/lib/firestore-errors";
import { logger } from "@/shared/lib/logger";

/**
 * Singleton de React Query fuera de React. Vive en `shared` (en Runa Forge estaba en
 * `app/providers`) para que `createWorkspaceSubcollectionApi` pueda invalidar cachés tras cada
 * escritura sin que `shared` importe hacia arriba (`app`), que FSD prohíbe.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      refetchOnWindowFocus: false,
    },
  },
  queryCache: new QueryCache({
    onError: (error, query) => {
      // FIX-2512: un `permission-denied` no se le anuncia a quien no puede resolverlo. Ver
      // `isPermissionDeniedError` para el razonamiento completo.
      if (isPermissionDeniedError(error)) {
        logger.firestoreError("queryCache.permissionDenied", error, {
          path: String(query.queryKey[0] ?? "desconocida"),
        });
        return;
      }
      toast.error(`No se pudo cargar la información: ${error.message}`);
    },
  }),
});
