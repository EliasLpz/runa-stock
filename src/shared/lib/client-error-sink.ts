import { APP_VERSION_FULL } from "./app-version";
import {
  CLIENT_ERROR_ENDPOINT,
  MAX_ERRORS_PER_REPORT,
  type ClientError,
  type ClientErrorReport,
} from "./client-error-report";
import { toErrorShape } from "./error-event";

/**
 * Cola de errores del navegador hacia `/api/client-errors` (fase 2, F2-2). La alimenta el logger en
 * producción; nada la llama directo.
 *
 * - Junta los errores un par de segundos y los manda en un solo envío.
 * - Descarta repetidos (mismo ámbito, contexto y mensaje) durante la vida de la página: un error en
 *   un bucle de render no puede mandar cien copias.
 * - Tope por página: pasado ese número se deja de reportar hasta recargar.
 * - Al ocultarse la página manda lo pendiente con `sendBeacon`, que sobrevive a la navegación.
 *
 * No importa Firebase: el uid lo pone `setClientErrorUser` desde la capa de la app.
 */

const FLUSH_DELAY_MS = 2_000;
const MAX_PER_PAGE = 30;

let queue: ClientError[] = [];
let sentThisPage = 0;
let timer: ReturnType<typeof setTimeout> | null = null;
let currentUid: string | null = null;
let listening = false;
const seen = new Set<string>();

/** La sesión avisa quién está dentro para poder cruzar el error con la cuenta. */
export function setClientErrorUser(uid: string | null) {
  currentUid = uid;
}

function cleanExtra(extra: Record<string, unknown> | undefined): ClientError["extra"] {
  if (!extra) return undefined;
  const entries = Object.entries(extra)
    .filter(([, value]) => value !== undefined)
    .slice(0, 10)
    .map(([key, value]): [string, string | number | boolean | null] => {
      if (value === null || typeof value === "number" || typeof value === "boolean") {
        return [key, value];
      }
      return [key, String(value).slice(0, 300)];
    });
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

function send(report: ClientErrorReport, useBeacon: boolean) {
  const body = JSON.stringify(report);
  try {
    if (useBeacon && typeof navigator !== "undefined" && "sendBeacon" in navigator) {
      const blob = new Blob([body], { type: "application/json" });
      if (navigator.sendBeacon(CLIENT_ERROR_ENDPOINT, blob)) return;
    }
    void fetch(CLIENT_ERROR_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Reportar un error nunca debe producir otro.
  }
}

/** Manda lo pendiente. `beacon` para cuando la página se va. */
export function flushClientErrors(beacon = false) {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  while (queue.length > 0) {
    const errors = queue.slice(0, MAX_ERRORS_PER_REPORT);
    queue = queue.slice(MAX_ERRORS_PER_REPORT);
    send({ version: APP_VERSION_FULL, uid: currentUid, errors }, beacon);
  }
}

function listenForPageHide() {
  if (listening || typeof document === "undefined") return;
  listening = true;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushClientErrors(true);
  });
}

export function enqueueClientError(
  scope: ClientError["scope"],
  context: string,
  error: unknown,
  extra?: Record<string, unknown>,
) {
  if (typeof window === "undefined") return;
  if (sentThisPage >= MAX_PER_PAGE) return;

  const shape = toErrorShape(error);
  const key = `${scope}|${context}|${shape.message}`;
  if (seen.has(key)) return;
  seen.add(key);
  sentThisPage += 1;

  queue.push({
    scope,
    context: context.slice(0, 200),
    name: shape.name.slice(0, 100),
    message: shape.message.slice(0, 2_000),
    stack: shape.stack?.slice(0, 8_000),
    page: window.location.pathname.slice(0, 500),
    extra: cleanExtra(extra),
  });

  listenForPageHide();
  if (!timer) timer = setTimeout(() => flushClientErrors(false), FLUSH_DELAY_MS);
}

/** Sólo para pruebas: vuelve la cola a su estado inicial. */
export function resetClientErrorSinkForTests() {
  queue = [];
  sentThisPage = 0;
  seen.clear();
  currentUid = null;
  if (timer) clearTimeout(timer);
  timer = null;
}
