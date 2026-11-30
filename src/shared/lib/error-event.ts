import { APP_VERSION_FULL } from "./app-version";

/**
 * Formato de un error para Cloud Logging + Error Reporting (fase 2, F2-1).
 *
 * App Hosting corre en Cloud Run: cada línea JSON que la app escribe en stdout/stderr llega a
 * Cloud Logging como `jsonPayload`, y `severity` se vuelve la severidad del registro. Con
 * `@type: ReportedErrorEvent`, Error Reporting agrupa el evento aunque no traiga stack; con stack,
 * lo agrupa por él. Referencia: https://docs.cloud.google.com/error-reporting/docs/formatting-error-messages
 *
 * Es una función pura (sin `console`, sin red) para poder probar el formato exacto y para que la
 * usen igual el logger del servidor y la ruta que recibe los errores del navegador.
 *
 * Regla de privacidad del logger: aquí nunca entra un payload de negocio (datos de los clientes de
 * una bodega). Sólo contexto, ruta, uid y la bodega como etiqueta.
 */

export const REPORTED_ERROR_EVENT_TYPE =
  "type.googleapis.com/google.devtools.clouderrorreporting.v1beta1.ReportedErrorEvent";

/** `runa-stock-server` para lo que pasa en Cloud Run; `runa-stock-web` para lo que reporta el
 * navegador por `/api/client-errors`. Error Reporting los muestra como servicios separados. */
export type ErrorEventService = "server" | "web";

export type ErrorEventInput = {
  service: ErrorEventService;
  /** Ámbito del logger: Firestore, Auth, Storage, App, Action, Server. */
  scope: string;
  /** Qué se estaba haciendo ("POST /api/workspace/members", "Guardar producto"). */
  context: string;
  error: unknown;
  /** Datos extra ya limpios (rutas de documento, ids). Nunca payloads. */
  extra?: Record<string, unknown>;
  httpRequest?: { method?: string; url?: string; userAgent?: string; referrer?: string };
  user?: string | null;
  workspaceId?: string | null;
  /** Versión de la app; por omisión la de este build. El navegador manda la suya. */
  version?: string;
};

/** Tope del mensaje: Cloud Logging acepta entradas de hasta 256 KB, pero un stack más largo que
 * esto no aporta nada y un error en bucle podría inflar la factura. */
const MAX_MESSAGE = 8_000;

/** Un error ya reducido a lo que se puede serializar, venga de un `Error` real o del JSON que
 * mandó el navegador. */
export type ErrorShape = { name: string; message: string; stack?: string };

export function toErrorShape(error: unknown): ErrorShape {
  if (error instanceof Error) {
    return { name: error.name || "Error", message: error.message, stack: error.stack };
  }
  if (
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    typeof (error as { message: unknown }).message === "string"
  ) {
    const shaped = error as { name?: unknown; message: string; stack?: unknown };
    return {
      name: typeof shaped.name === "string" && shaped.name ? shaped.name : "Error",
      message: shaped.message,
      stack: typeof shaped.stack === "string" ? shaped.stack : undefined,
    };
  }
  if (typeof error === "string") return { name: "Error", message: error };
  if (error === undefined) return { name: "Error", message: "(sin error adjunto)" };
  try {
    return { name: "Error", message: JSON.stringify(error) ?? String(error) };
  } catch {
    return { name: "Error", message: String(error) };
  }
}

/**
 * Marcos de un stack de JavaScript, sin la primera línea (`Nombre: mensaje`). V8 los escribe como
 * `    at fn (archivo:1:2)`; Firefox y Safari como `fn@archivo:1:2`.
 */
function stackFrames(stack: string | undefined): string[] {
  if (!stack) return [];
  return stack
    .split("\n")
    .map((line) => line.trimEnd())
    .filter((line) => /^\s+at\s/.test(line) || /^[^\s@]*@\S+:\d+:\d+$/.test(line.trim()));
}

/**
 * Mensaje en el formato que Error Reporting reconoce como stack de JavaScript: primera línea
 * `Nombre: mensaje` y luego los marcos. El contexto va en la primera línea para que el grupo diga
 * qué falló sin abrirlo.
 */
export function formatErrorMessage(scope: string, context: string, shape: ErrorShape): string {
  const head = `${shape.name}: [RunaStock:${scope}] ${context}: ${shape.message}`;
  const frames = stackFrames(shape.stack);
  const message = frames.length > 0 ? `${head}\n${frames.join("\n")}` : head;
  return message.length > MAX_MESSAGE ? `${message.slice(0, MAX_MESSAGE)}…` : message;
}

function cleanExtra(extra: Record<string, unknown> | undefined): Record<string, unknown> {
  if (!extra) return {};
  return Object.fromEntries(Object.entries(extra).filter(([, value]) => value !== undefined));
}

export function buildErrorEvent(input: ErrorEventInput): Record<string, unknown> {
  const shape = toErrorShape(input.error);
  const message = formatErrorMessage(input.scope, input.context, shape);
  const hasStack = stackFrames(shape.stack).length > 0;
  const extra = cleanExtra(input.extra);

  const context: Record<string, unknown> = {};
  if (input.httpRequest) {
    context.httpRequest = Object.fromEntries(
      Object.entries(input.httpRequest).filter(([, value]) => typeof value === "string" && value),
    );
  }
  if (input.user) context.user = input.user;
  // Sin stack, Error Reporting exige `reportLocation`: se usa el contexto como "función" para que
  // cada acción quede en su propio grupo.
  if (!hasStack) {
    context.reportLocation = {
      filePath: `runa-stock/${input.scope}`,
      lineNumber: 0,
      functionName: input.context.slice(0, 200),
    };
  }

  const labels: Record<string, string> = { scope: input.scope };
  if (input.workspaceId) labels.workspaceId = input.workspaceId;

  return {
    severity: "ERROR",
    message,
    "@type": REPORTED_ERROR_EVENT_TYPE,
    serviceContext: {
      service: input.service === "web" ? "runa-stock-web" : "runa-stock-server",
      version: input.version ?? APP_VERSION_FULL,
    },
    context,
    "logging.googleapis.com/labels": labels,
    // Bajo su propia llave: un `extra` con `message` o `severity` no puede pisar el formato.
    ...(Object.keys(extra).length > 0 ? { detalle: extra } : {}),
  };
}
