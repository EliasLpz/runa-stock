import { z } from "zod";

/**
 * Contrato entre el navegador y `POST /api/client-errors` (fase 2, F2-2). Crashlytics no tiene SDK
 * web y Error Reporting no recibe errores del navegador sin exponer una llave, así que el navegador
 * se los manda a la app y la ruta los escribe en Cloud Logging con el formato de `error-event.ts`.
 *
 * Los topes son los que protegen la factura de logs: nadie autenticado firma esto (la tienda es
 * pública), así que la ruta no confía en el tamaño ni en la cantidad.
 */

export const CLIENT_ERROR_ENDPOINT = "/api/client-errors";
export const MAX_ERRORS_PER_REPORT = 10;

const shortText = (max: number) => z.string().max(max);

export const clientErrorSchema = z.object({
  scope: z.enum(["Firestore", "Auth", "Storage", "App", "Action", "Server"]),
  context: shortText(200),
  name: shortText(100),
  message: shortText(2_000),
  stack: shortText(8_000).optional(),
  /** `location.pathname` (sin query: puede traer datos). */
  page: shortText(500),
  /** Rutas de documento o ids que el logger ya deja salir en producción. */
  extra: z
    .record(z.union([z.string().max(300), z.number(), z.boolean(), z.null()]))
    .refine((value) => Object.keys(value).length <= 10, "Demasiados campos")
    .optional(),
});

export const clientErrorReportSchema = z.object({
  version: shortText(40),
  /** uid de la sesión, si hay. Lo declara el navegador: sirve para cruzar, no para autorizar. */
  uid: shortText(128).nullable().optional(),
  errors: z.array(clientErrorSchema).min(1).max(MAX_ERRORS_PER_REPORT),
});

export type ClientError = z.infer<typeof clientErrorSchema>;
export type ClientErrorReport = z.infer<typeof clientErrorReportSchema>;
