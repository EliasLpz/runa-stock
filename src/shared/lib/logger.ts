import { enqueueClientError } from "./client-error-sink";
import { buildErrorEvent } from "./error-event";

const IS_DEV = process.env.NODE_ENV !== "production";
const IS_SERVER = typeof window === "undefined";

type LogScope = "Firestore" | "Auth" | "Storage" | "App" | "Action" | "Server";

/**
 * Un color por ámbito, en los dos dialectos que hablan las consolas que usamos: CSS para `%c` en
 * el navegador y ANSI para la terminal de `next dev`. Node acepta `%c` pero lo ignora, así que sin
 * la variante ANSI el servidor imprimiría en gris plano.
 */
const SCOPE_COLOR: Record<LogScope, { css: string; ansi: string }> = {
  Firestore: { css: "#06b6d4", ansi: "\u001b[36m" },
  Auth: { css: "#f97316", ansi: "\u001b[33m" },
  Storage: { css: "#a78bfa", ansi: "\u001b[35m" },
  App: { css: "#a1a1aa", ansi: "\u001b[37m" },
  Action: { css: "#f59e0b", ansi: "\u001b[33m" },
  Server: { css: "#22d3ee", ansi: "\u001b[36m" },
};

const ANSI_RESET = "\u001b[0m";
const ANSI_BOLD = "\u001b[1m";
const ANSI_DIM = "\u001b[2m";

/**
 * Marcos de stack de este archivo. `parseCallSite` los descarta para que el sitio reportado sea el
 * del `catch` que llamó al logger y no el del logger mismo. Se compara contra la ruta ya
 * normalizada (siempre con `/`) y por prefijo exacto, no por subcadena: `logger.test.ts` también
 * contiene "shared/lib/logger" y descartarlo dejaría a las pruebas sin sitio que verificar.
 */
const LOGGER_MODULE = "src/shared/lib/logger.ts";

/**
 * Un marco de stack en formato V8 (`at fn (archivo:línea:columna)`, con o sin `fn`, con o sin
 * paréntesis) o en el de Firefox/Safari (`fn@archivo:línea:columna`). Los dos exponen los mismos
 * cuatro grupos en el mismo orden: función, ubicación, línea y columna. Son grupos numerados y no
 * con nombre porque el `target` de `tsconfig.json` es anterior a ES2018.
 */
const V8_FRAME = /^at\s+(?:async\s+)?(?:([^\s()]+)\s+)?\(?(.+):(\d+):(\d+)\)?$/;
const SPIDERMONKEY_FRAME = /^([^@\s]*)@(.+):(\d+):(\d+)$/;

/**
 * Convierte la ubicación cruda de un marco en una ruta del repositorio. En desarrollo, Next
 * envuelve cada módulo con un esquema propio que cambia según el runtime y el bundler:
 *
 * - `webpack-internal:///(app-pages-browser)/./src/features/x/ui/Y.tsx`
 * - `webpack-internal:///(rsc)/./src/app/api/x/route.ts`
 * - `[project]/src/app/x/page.tsx` (Turbopack)
 * - `file:///F:/Develop/.../src/shared/api/storage.ts`
 *
 * Todos comparten el mismo ancla útil: el último `/src/`. Cuando no lo hay (React, Next, un
 * `node_modules`), devuelve `null` y el marco se descarta — un stack que apunta al interior del
 * framework no le dice nada a nadie.
 */
function toRepoPath(location: string): string | null {
  const normalized = location.replace(/\\/g, "/");
  // Una dependencia con su propio `src/` compilado dentro también satisface el ancla: sin esta
  // guarda, el sitio de una ruta de servidor salía como `src/api/context.js · ContextAPI.with()`,
  // que es OpenTelemetry envolviendo al handler, no el `catch` de nadie.
  if (normalized.includes("/node_modules/")) return null;
  const index = normalized.lastIndexOf("/src/");
  if (index === -1) return null;
  return normalized.slice(index + 1);
}

/**
 * Primer marco de la app dentro de un stack. Es la respuesta a "¿desde qué archivo se llamó?",
 * que es justo lo que no se puede deducir de un `toast.error` a secas.
 *
 * Se exporta sólo para poder probarla: el stack real depende del bundler y del navegador, y este
 * parser es la pieza que se rompe callada el día que Next cambie el prefijo de sus módulos.
 */
export function parseCallSite(stack: string | undefined): string | null {
  if (!stack) return null;
  for (const raw of stack.split("\n")) {
    const line = raw.trim();
    const match = line.startsWith("at ")
      ? V8_FRAME.exec(line)
      : line.includes("@")
        ? SPIDERMONKEY_FRAME.exec(line)
        : null;
    if (!match) continue;

    const [, fn, location, lineNumber, column] = match;
    const file = toRepoPath(location);
    if (!file || file.startsWith(LOGGER_MODULE)) continue;

    const where = `${file}:${lineNumber}:${column}`;
    return fn && fn !== "<anonymous>" && fn !== "Object" ? `${where} · ${fn}()` : where;
  }
  return null;
}

/**
 * Rastro sintético que apunta al `catch` que llamó al logger, ya recortado de los marcos de este
 * archivo. Se usa de dos formas y por eso existe como objeto y no como cadena:
 *
 * 1. `parseCallSite` lo lee para poner `src/…/Archivo.tsx:línea` en el encabezado. Funciona
 *    siempre que el marco traiga una ruta reconocible: la terminal del servidor, un navegador
 *    con Webpack, Firefox, y las pruebas.
 * 2. Cuando no la trae —el caso de **Turbopack**, el bundler por omisión de Next 16, que sirve
 *    todo `src/` en un solo chunk con nombre opaco (`src_1hmx-in._.js`)— el objeto se imprime
 *    tal cual dentro del grupo. Las DevTools sí aplican el source map al renderizar el rastro de
 *    un `Error`, así que ahí aparece el archivo y la línea reales, y además como enlace.
 *
 * `Error.captureStackTrace` es de V8 (Chrome, Edge, Node): quita `devReport` y todo lo que esté
 * por encima, y la línea que sobra al frente es el método público del logger, que se descarta a
 * mano. Donde no existe (Firefox, Safari) el rastro queda completo y `parseCallSite` hace su
 * trabajo de siempre saltando los marcos por ruta.
 */
function captureTrace(): Error {
  const trace = new Error("sitio de llamada");
  const capture = (
    Error as unknown as { captureStackTrace?: (target: object, from: unknown) => void }
  ).captureStackTrace;
  if (typeof capture !== "function") return trace;

  capture(trace, devReport);
  const lines = trace.stack?.split("\n");
  if (lines && lines.length > 2) trace.stack = [lines[0], ...lines.slice(2)].join("\n");
  return trace;
}

function describeError(error: unknown): string {
  if (error instanceof Error) return `${error.name}: ${error.message}`;
  if (typeof error === "string") return error;
  if (error === undefined) return "(sin error adjunto)";
  try {
    return JSON.stringify(error) ?? String(error);
  } catch {
    return String(error);
  }
}

function indentBlock(text: string): string {
  return text
    .split("\n")
    .map((line) => `    ${line}`)
    .join("\n");
}

/**
 * La salida de desarrollo. Un grupo por evento con insignia de color, el contexto, el sitio de
 * llamada y —dentro— el mensaje, el código, los datos extra y el error crudo (expandible en el
 * navegador, con su stack completo en la terminal).
 *
 * Nunca se llama en producción: allí cada evento sale como una sola línea compacta por
 * `reportToConsole` (sin payload). Como `IS_DEV` sale de `process.env.NODE_ENV`, que Next sustituye
 * literalmente al compilar, estas ramas desaparecen del paquete de cliente en el build de producción.
 */
function devReport(
  level: "error" | "debug",
  scope: LogScope,
  context: string,
  error: unknown,
  fields: Record<string, unknown> = {},
) {
  const trace = captureTrace();
  const site = parseCallSite(trace.stack);
  const color = SCOPE_COLOR[scope];
  const entries = Object.entries(fields).filter(([, value]) => value !== undefined);

  if (IS_SERVER) {
    const head =
      `${color.ansi}${ANSI_BOLD}[RunaStock:${scope}]${ANSI_RESET} ${ANSI_BOLD}${context}${ANSI_RESET}` +
      (site ? ` ${ANSI_DIM}-> ${site}${ANSI_RESET}` : "");
    const body = entries.map(
      ([key, value]) => `  ${ANSI_DIM}${key}:${ANSI_RESET} ${describeError(value)}`,
    );
    // El stack va escrito dentro del mismo texto en vez de pasar el objeto como segundo
    // argumento: `next dev` proxea la consola del servidor a un registro estructurado
    // (`.next/dev/logs/next-development.log`) que de un `Error` sólo conserva su `toString()`.
    // Escribiéndolo, la terminal y el archivo dicen exactamente lo mismo.
    const detail = error instanceof Error && error.stack ? error.stack : describeError(error);
    const write = level === "error" ? console.error : console.debug;
    write([head, ...body, `${ANSI_DIM}${indentBlock(detail)}${ANSI_RESET}`].join("\n"));
    return;
  }

  const open = level === "error" ? console.group : console.groupCollapsed;
  open(
    `%c ${scope} %c ${context}%c${site ? `  ${site}` : ""}`,
    `background:${color.css};color:#09090b;font-weight:700;border-radius:3px`,
    "color:inherit;font-weight:600",
    "color:#a1a1aa;font-weight:400",
  );
  console.log(`%c${describeError(error)}`, `color:${color.css}`);
  for (const [key, value] of entries) {
    console.log(`%c${key}`, "color:#a1a1aa;font-weight:600", value);
  }
  if (!site) console.log("%csitio", "color:#a1a1aa;font-weight:600", trace);
  if (error !== undefined) {
    if (level === "error") console.error(error);
    else console.log(error);
  }
  console.groupEnd();
}

/**
 * Salida de producción. Runa Stock no usa Sentry (§3.2 del plan); desde la fase 2 (F2-1/F2-2) los
 * errores van a **Error Reporting** de Google por dos caminos, ambos sin dependencias:
 *
 * - **Servidor** (rutas `/api`, Server Components): una línea JSON a stdout con el formato de
 *   `error-event.ts`. App Hosting la recoge en Cloud Logging y Error Reporting la agrupa.
 * - **Navegador**: la línea de siempre en la consola del dispositivo y, además, a la cola de
 *   `client-error-sink.ts`, que la manda a `/api/client-errors`.
 *
 * Es la única función que decide el destino: cambiar de proveedor es cambiar este cuerpo y nada más.
 *
 * `extra` nunca lleva payloads de negocio (datos de clientes de una bodega): sólo ruta y contexto.
 */
function reportToConsole(
  scope: LogScope,
  context: string,
  error: unknown,
  extra?: Record<string, unknown>,
) {
  if (IS_DEV) return;
  if (IS_SERVER) {
    const workspaceId = extra?.workspaceId ?? extra?.wid;
    console.error(
      JSON.stringify(
        buildErrorEvent({
          service: "server",
          scope,
          context,
          error,
          extra,
          workspaceId: typeof workspaceId === "string" ? workspaceId : null,
        }),
      ),
    );
    return;
  }
  const suffix = extra && Object.keys(extra).length > 0 ? ` ${JSON.stringify(extra)}` : "";
  console.error(`[RunaStock:${scope}] ${context}: ${describeError(error)}${suffix}`);
  enqueueClientError(scope, context, error, extra);
}

/**
 * ¿Este error es un `fetch` que el navegador abortó porque la página se estaba yendo? (Fase
 * 60.19). No hay un tipo que lo diga: un aborto por navegación llega como `TypeError: Failed to
 * fetch` en Chrome, `Load failed` en Safari, `NetworkError...` en Firefox, o como un `AbortError`
 * — exactamente lo mismo que una caída real de red. La diferencia no está en el error, está en
 * quién lo sufre, y por eso esta función no se usa sola: la usa `logger.fetchError`, que sólo se
 * invoca desde llamadas idempotentes que se reintentan en el siguiente ingreso.
 *
 * El caso que la origina (heredado de Runa Forge): salir de la página mientras un
 * `acceptPendingInvite` sigue en vuelo. No hay nada que arreglar, y una alerta que no exige ninguna
 * acción es la que enseña a ignorar las que sí.
 */
export function isNavigationAbort(error: unknown): boolean {
  if (error instanceof DOMException && error.name === "AbortError") return true;
  if (!(error instanceof TypeError)) return false;
  return /failed to fetch|load failed|networkerror|network error/i.test(error.message);
}

/**
 * Logger central de errores (copiado de Runa Forge **sin Sentry**, misma API).
 *
 * En desarrollo, salida rica con sitio de llamada (`devReport`). En producción, Error Reporting de
 * Google (`reportToConsole`); `ignored` no imprime ni reporta nada.
 */
export const logger = {
  firestoreError(context: string, error: unknown, details?: { path?: string; payload?: unknown }) {
    if (IS_DEV) {
      devReport("error", "Firestore", context, error, {
        código: isFirebaseError(error) ? error.code : undefined,
        ruta: details?.path,
        payload: details?.payload,
      });
      return;
    }
    // `payload` puede traer datos de negocio de un cliente final de la bodega: nunca sale de esta
    // función en producción, sólo la ruta del documento.
    reportToConsole("Firestore", context, error, { path: details?.path });
  },
  authError(context: string, error: unknown) {
    if (IS_DEV) {
      devReport("error", "Auth", context, error, {
        código: isFirebaseError(error) ? error.code : undefined,
      });
      return;
    }
    reportToConsole("Auth", context, error);
  },
  storageError(context: string, error: unknown, details?: { path?: string }) {
    if (IS_DEV) {
      devReport("error", "Storage", context, error, {
        código: isFirebaseError(error) ? error.code : undefined,
        ruta: details?.path,
      });
      return;
    }
    reportToConsole("Storage", context, error, { path: details?.path });
  },
  /**
   * Fallo de una interacción de la bodega o del punto en el navegador: guardar un formulario, borrar una fila,
   * mover una pieza del tablero (FIX-2001). Es la entrada por defecto de un `catch` de cliente
   * que hasta ahora sólo levantaba un `toast.error` y tiraba el error a la basura.
   *
   * No sustituye al toast: el toast es para quien usa la app, esto es para quien programa.
   */
  actionError(context: string, error: unknown, details?: Record<string, unknown>) {
    if (IS_DEV) {
      devReport("error", "Action", context, error, {
        código: isFirebaseError(error) ? error.code : undefined,
        ...details,
      });
      return;
    }
    reportToConsole("Action", context, error, details);
  },
  /**
   * Fallo de una ruta de servidor o un proceso programado (FIX-2001). En producción el evento lleva
   * el stack completo dentro del JSON (F2-1): Error Reporting lo agrupa y Cloud Logging guarda la
   * petición concreta.
   */
  serverError(context: string, error: unknown, details?: Record<string, unknown>) {
    if (IS_DEV) {
      devReport("error", "Server", context, error, details);
      return;
    }
    reportToConsole("Server", context, error, details);
  },
  /**
   * Error que se traga a propósito porque el flujo tiene una salida válida sin él: un
   * `localStorage` bloqueado en modo privado, un `share` nativo que el usuario canceló (FIX-2001).
   *
   * En desarrollo se imprime con `console.debug` —nivel Verbose del navegador, apagado por
   * defecto— para que exista cuando se busca sin ensuciar la consola cuando no. En producción no
   * se imprime **ni se reporta**: por definición no hay nada que arreglar, y una alerta que no
   * exige ninguna acción es la que enseña a ignorar las que sí.
   */
  ignored(context: string, error: unknown, reason: string) {
    if (!IS_DEV) return;
    devReport("debug", "App", context, error, { motivo: reason });
  },
  /**
   * Fallo de una llamada `fetch` a una ruta propia de la app (Fase 60.19). Se separa de
   * `firestoreError` por una razón única: **decide el nivel por sí misma**. Un aborto por
   * navegación baja a migaja — queda en el evento siguiente, si es que hay uno, en vez de crear
   * un incidente propio— y cualquier otra cosa sube a excepción normal.
   *
   * Esa decisión vive aquí y no en el `.catch` del llamador a propósito: dejársela al llamador
   * significa que el próximo `fetch` que alguien envuelva vuelve a reportar el ruido como error.
   * Usálo sólo en llamadas idempotentes: si perder la petición tiene consecuencias, el aborto
   * SÍ es un incidente y esto lo escondería.
   */
  fetchError(context: string, error: unknown, details?: { path?: string }) {
    if (isNavigationAbort(error)) {
      if (IS_DEV) {
        devReport("debug", "App", context, error, {
          motivo: "fetch abortado por navegación (no es un fallo)",
          ruta: details?.path,
        });
        return;
      }
      return;
    }

    if (IS_DEV) {
      devReport("error", "App", context, error, { ruta: details?.path });
      return;
    }
    reportToConsole("App", context, error, { path: details?.path });
  },

  /** Para los `error.tsx`/`global-error.tsx` del App Router y cualquier ruta de servidor que no
   * encaje en Firestore/Auth/Storage. */
  captureException(context: string, error: unknown, extra?: Record<string, unknown>) {
    if (IS_DEV) {
      devReport("error", "App", context, error, extra);
      return;
    }
    reportToConsole("App", context, error, extra);
  },
};

export function isFirebaseError(error: unknown): error is { code: string } {
  return typeof error === "object" && error !== null && "code" in error;
}
