import type { Instrumentation } from "next";
import { buildErrorEvent } from "@/shared/lib/error-event";

/**
 * Errores de servidor que nadie atrapó (fase 2, F2-1): Server Components, rutas `/api`, server
 * actions y `proxy.ts`. Los que sí se atrapan pasan por `logger.serverError` desde su `catch`; este
 * gancho cubre el resto con el mismo formato de Error Reporting.
 *
 * Sólo en producción: en `next dev` el overlay y la terminal ya los muestran con su stack. Un
 * error de render puede llegar ya procesado por React; el `digest` es el que el usuario ve en la
 * pantalla de error (`error.tsx`) y sirve para encontrarlo aquí.
 *
 * Next también imprime su propia línea de texto con el error: en Error Reporting puede aparecer un
 * grupo gemelo sin contexto. El bueno es el que dice `[RunaStock:Server] Solicitud …`.
 */
export const onRequestError: Instrumentation.onRequestError = (error, request, context) => {
  if (process.env.NODE_ENV !== "production") return;

  const digest =
    typeof error === "object" && error !== null && "digest" in error
      ? String((error as { digest: unknown }).digest)
      : undefined;
  // Sin query: puede traer datos de quien usa la app.
  const path = request.path.split("?")[0];
  const userAgent = request.headers["user-agent"];

  console.error(
    JSON.stringify(
      buildErrorEvent({
        service: "server",
        scope: "Server",
        context: `Solicitud ${context.routeType} ${context.routePath}`,
        error,
        httpRequest: {
          method: request.method,
          url: path,
          userAgent: typeof userAgent === "string" ? userAgent : undefined,
        },
        extra: { digest, renderSource: context.renderSource },
      }),
    ),
  );
};
