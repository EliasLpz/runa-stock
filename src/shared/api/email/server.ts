import "server-only";
import type { Firestore } from "firebase-admin/firestore";
import { HEX_COLOR } from "@/shared/lib/contrast";
import { logger } from "@/shared/lib/logger";
import { storageObjectPath } from "@/shared/lib/storage-object-path";
import type { EmailBrand } from "./layout";

/**
 * Envío de correo con Resend (fase 2, F2-4; D-F2.1). Se llama a su API REST con `fetch`: no hay SDK
 * ni dependencia nueva. https://resend.com/docs/api-reference/emails/send-email
 *
 * - `RESEND_API_KEY` (secreto cargado en la consola de App Hosting). Sin ella **no se envía**
 *   y la llamada devuelve `skipped`: local, emuladores y e2e nunca mandan correos reales.
 * - `EMAIL_FROM_ADDRESS` (opcional): el remitente, de un dominio verificado en Resend. Sin ella,
 *   `stock@runaforge.app` (D-F2.2). El nombre visible cambia por correo ("CDR vía Runa Stock").
 *
 * Nunca lanza: un correo que falla no puede tumbar la operación que lo pidió ("avisa y no
 * bloquea"). Quien llama decide qué decirle a la persona según el `status`.
 */

const RESEND_ENDPOINT = "https://api.resend.com/emails";
const DEFAULT_FROM_ADDRESS = "stock@runaforge.app";
const TIMEOUT_MS = 10_000;

/**
 * Tope opcional de correos por bodega y por día (hora de México), de `EMAIL_DAILY_LIMIT_PER_WORKSPACE`.
 * Vacía, cero o inválida = **sin tope** (decisión de Elias, 30-nov-2026: no hay planes). Existe para
 * frenar a una bodega que dispare demasiados: el plan Free de Resend (100 al día) es de toda la
 * cuenta y se comparte con Runa Forge. Con o sin tope, el conteo diario se guarda en `emailUsage`
 * para ver cuántos manda cada bodega.
 */
export function emailDailyLimitPerWorkspace(): number | null {
  const raw = process.env.EMAIL_DAILY_LIMIT_PER_WORKSPACE?.trim();
  if (!raw) return null;
  const value = Number(raw);
  return Number.isInteger(value) && value > 0 ? value : null;
}

export type EmailAttachment = { filename: string; /** base64 */ content: string };

export type SendEmailInput = {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Nombre visible del remitente; por omisión "Runa Stock". */
  fromName?: string;
  /** Dirección del remitente; por omisión `EMAIL_FROM_ADDRESS` (las campañas usan la suya). */
  fromAddress?: string;
  replyTo?: string | null;
  /** Evita duplicados si la misma operación se reintenta (Resend lo respeta 24 h). */
  idempotencyKey?: string;
  attachments?: EmailAttachment[];
  /** Etiquetas de Resend para filtrar en su panel (sólo letras, números, `_` y `-`). */
  tags?: Record<string, string>;
};

export type SendEmailResult =
  | { status: "sent"; id: string }
  | { status: "skipped"; reason: "sin-llave" | "tope-diario" | "duplicado" }
  | { status: "failed"; error: string };

/** URL pública de la app para los enlaces de los correos. Sin `NEXT_PUBLIC_APP_URL` usa el host de
 * producción (`PLATFORM_HOSTNAMES` en `entities/domain`), nunca el de la petición. */
export function emailBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || "https://stock.runaforge.app").replace(/\/+$/, "");
}

/** Si la URL de Storage apunta a un JPEG (no tiene transparencia que se pueda volver negra). */
function isOpaqueImageUrl(url: string): boolean {
  return /\.jpe?g$/i.test(storageObjectPath(url) ?? "");
}

/**
 * Marca de la bodega para sus correos, leída de `workspaces/{wid}` (`name`, `theme.logoFlatUrl` /
 * `theme.primary`, Fase 13). Se valida aquí sin depender de `entities/workspace`: sólo un logo
 * `https` y un color `#rrggbb`. `name` reemplaza al de la bodega (p. ej. el título de su tienda).
 *
 * El logo es la versión plana (1.2.4), sin transparencia: el original suele ser WebP con alfa, que
 * Outlook no pinta y que otros clientes rellenan de negro. Una bodega que guardó su logo antes de
 * la versión plana sólo lo lleva si es JPEG (ya es opaco); si no, sale su nombre en texto.
 */
export function emailBrandFromWorkspace(
  data: Record<string, unknown> | undefined,
  name?: string | null,
): EmailBrand {
  const theme = (data?.theme ?? {}) as Record<string, unknown>;
  const flat = typeof theme.logoFlatUrl === "string" ? theme.logoFlatUrl : null;
  const original = typeof theme.logoUrl === "string" ? theme.logoUrl : null;
  const logo = original ? flat || (isOpaqueImageUrl(original) ? original : null) : null;
  const color = typeof theme.primary === "string" ? theme.primary : null;
  return {
    name: name?.trim() || (typeof data?.name === "string" ? data.name : "") || "Runa Stock",
    logoUrl: logo && logo.startsWith("https://") ? logo : null,
    color: color && HEX_COLOR.test(color) ? color.toLowerCase() : null,
  };
}

/** Lee la bodega y arma su marca; si no se puede leer, sólo el nombre dado. Nunca lanza. */
export async function loadWorkspaceEmailBrand(
  db: Firestore,
  workspaceId: string,
  name?: string | null,
): Promise<EmailBrand> {
  try {
    const snapshot = await db.collection("workspaces").doc(workspaceId).get();
    return emailBrandFromWorkspace(snapshot.data(), name);
  } catch (error) {
    logger.serverError("loadWorkspaceEmailBrand", error, { workspaceId });
    return { name: name?.trim() || "Runa Stock" };
  }
}

/** Comillas, `<`, `>` y saltos de línea fuera: el nombre viaja dentro de la cabecera `From`. */
function headerName(name: string): string {
  return name
    .replace(/[\r\n"<>\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

function tagValue(value: string): string {
  return value.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 256);
}

export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return { status: "skipped", reason: "sin-llave" };

  const address = input.fromAddress || process.env.EMAIL_FROM_ADDRESS || DEFAULT_FROM_ADDRESS;
  const name = headerName(input.fromName ?? "Runa Stock") || "Runa Stock";
  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
  };
  if (input.idempotencyKey) headers["Idempotency-Key"] = input.idempotencyKey.slice(0, 256);

  try {
    const response = await fetch(RESEND_ENDPOINT, {
      method: "POST",
      headers,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      body: JSON.stringify({
        from: `"${name}" <${address}>`,
        to: [input.to],
        subject: input.subject.replace(/[\r\n]+/g, " ").slice(0, 200),
        html: input.html,
        text: input.text,
        ...(input.replyTo ? { reply_to: input.replyTo } : {}),
        ...(input.attachments?.length ? { attachments: input.attachments } : {}),
        ...(input.tags
          ? {
              tags: Object.entries(input.tags).map(([key, value]) => ({
                name: tagValue(key),
                value: tagValue(value),
              })),
            }
          : {}),
      }),
    });
    const payload = (await response.json().catch(() => ({}))) as {
      id?: unknown;
      message?: unknown;
    };
    if (!response.ok || typeof payload.id !== "string") {
      const error =
        typeof payload.message === "string"
          ? payload.message
          : `Resend respondió ${response.status}`;
      logger.serverError("sendEmail", new Error(error), { status: response.status });
      return { status: "failed", error };
    }
    return { status: "sent", id: payload.id };
  } catch (error) {
    logger.serverError("sendEmail", error);
    return { status: "failed", error: error instanceof Error ? error.message : String(error) };
  }
}

const RESEND_BATCH_ENDPOINT = "https://api.resend.com/emails/batch";
/** Lo más que acepta `/emails/batch` de Resend en una llamada. */
export const EMAIL_BATCH_SIZE = 100;

export type BatchEmail = {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Encabezados extra (`List-Unsubscribe` de las campañas, Fase 25). */
  headers?: Record<string, string>;
};

export type BatchEmailResult = { to: string } & (
  { status: "sent"; id: string } | { status: "failed"; error: string }
);

/**
 * Envío en tandas de 100 (Fase 25, D-25.2 y D-25.6): una llamada a `/emails/batch` por tanda, con el
 * mismo remitente para todos. Sin `RESEND_API_KEY` no manda nada y devuelve `null`. Nunca lanza: una
 * tanda que falla deja sus correos como `failed` y sigue con la siguiente.
 * https://resend.com/docs/api-reference/emails/send-batch-emails
 */
export async function sendEmailBatch(
  emails: BatchEmail[],
  options: { fromName?: string; fromAddress?: string; replyTo?: string | null; tag?: string } = {},
): Promise<BatchEmailResult[] | null> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return null;
  const address = options.fromAddress || process.env.EMAIL_FROM_ADDRESS || DEFAULT_FROM_ADDRESS;
  const name = headerName(options.fromName ?? "Runa Stock") || "Runa Stock";
  const results: BatchEmailResult[] = [];
  for (let start = 0; start < emails.length; start += EMAIL_BATCH_SIZE) {
    const chunk = emails.slice(start, start + EMAIL_BATCH_SIZE);
    try {
      const response = await fetch(RESEND_BATCH_ENDPOINT, {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        signal: AbortSignal.timeout(30_000),
        body: JSON.stringify(
          chunk.map((email) => ({
            from: `"${name}" <${address}>`,
            to: [email.to],
            subject: email.subject.replace(/[\r\n]+/g, " ").slice(0, 200),
            html: email.html,
            text: email.text,
            ...(options.replyTo ? { reply_to: options.replyTo } : {}),
            ...(email.headers ? { headers: email.headers } : {}),
            ...(options.tag ? { tags: [{ name: "kind", value: tagValue(options.tag) }] } : {}),
          })),
        ),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        data?: Array<{ id?: unknown }>;
        message?: unknown;
      };
      if (!response.ok || !Array.isArray(payload.data)) {
        const error =
          typeof payload.message === "string"
            ? payload.message
            : `Resend respondió ${response.status}`;
        logger.serverError("sendEmailBatch", new Error(error), { status: response.status });
        results.push(...chunk.map((email) => ({ to: email.to, status: "failed" as const, error })));
        continue;
      }
      chunk.forEach((email, index) => {
        const id = payload.data?.[index]?.id;
        results.push(
          typeof id === "string"
            ? { to: email.to, status: "sent", id }
            : { to: email.to, status: "failed", error: "Resend no devolvió id" },
        );
      });
    } catch (error) {
      logger.serverError("sendEmailBatch", error);
      const message = error instanceof Error ? error.message : String(error);
      results.push(
        ...chunk.map((email) => ({ to: email.to, status: "failed" as const, error: message })),
      );
    }
  }
  return results;
}

/** Día calendario en la Ciudad de México (`2026-11-30`), que es como cuenta el tope diario. */
export function mexicoDay(now: number): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Mexico_City",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(now));
}

export type WorkspaceEmailInput = SendEmailInput & {
  workspaceId: string;
  /** Nombre de la plantilla para la bitácora ("invitacion", "bodega-aprobada"). */
  template: string;
  /**
   * Id fijo de la bitácora para mandar **una sola vez** un mismo hecho (`ticket-listo__{id}`): si ya
   * existe, no se manda y vuelve `duplicado`. Sin él, cada llamada es un envío nuevo.
   */
  logId?: string;
  actorUid: string | null;
  now?: number;
};

/**
 * Correo a nombre de una bodega: lleva la cuenta diaria (y respeta el tope, si hay) y deja bitácora en
 * `workspaces/{wid}/emailLog` (Admin SDK; las reglas no la abren y se borra con la bodega).
 * Nunca lanza.
 */
export async function sendWorkspaceEmail(
  db: Firestore,
  input: WorkspaceEmailInput,
): Promise<SendEmailResult> {
  // Sin llave (local, emuladores, pruebas) no se toca Firestore: ni tope ni bitácora.
  if (!process.env.RESEND_API_KEY) return { status: "skipped", reason: "sin-llave" };

  const now = input.now ?? Date.now();
  const workspaceRef = db.collection("workspaces").doc(input.workspaceId);
  const logRef = input.logId
    ? workspaceRef.collection("emailLog").doc(input.logId)
    : workspaceRef.collection("emailLog").doc();

  // Primero el registro (como `pushLog`): si ya existe, ese hecho ya se mandó.
  if (input.logId) {
    try {
      await logRef.create({ template: input.template, status: "pending", createdAt: now });
    } catch {
      return { status: "skipped", reason: "duplicado" };
    }
  }

  let result: SendEmailResult;
  try {
    const usageRef = workspaceRef.collection("emailUsage").doc(mexicoDay(now));
    const limit = emailDailyLimitPerWorkspace();
    const allowed = await db.runTransaction(async (transaction) => {
      const usage = await transaction.get(usageRef);
      const count = Number(usage.data()?.count ?? 0);
      if (limit !== null && count >= limit) return false;
      transaction.set(usageRef, { count: count + 1, updatedAt: now }, { merge: true });
      return true;
    });
    result = allowed ? await sendEmail(input) : { status: "skipped", reason: "tope-diario" };
  } catch (error) {
    logger.serverError("sendWorkspaceEmail", error, { workspaceId: input.workspaceId });
    result = { status: "failed", error: error instanceof Error ? error.message : String(error) };
  }

  try {
    await logRef.set({
      template: input.template,
      to: input.to,
      subject: input.subject,
      status: result.status,
      providerId: result.status === "sent" ? result.id : null,
      detail: result.status === "sent" ? null : "reason" in result ? result.reason : result.error,
      actorUid: input.actorUid,
      createdAt: now,
    });
  } catch (error) {
    logger.serverError("sendWorkspaceEmail.log", error, { workspaceId: input.workspaceId });
  }
  return result;
}
