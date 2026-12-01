import "server-only";
import type { Firestore } from "firebase-admin/firestore";
import { PLATFORM_HOSTNAMES } from "@/entities/domain/lib/rewrite";

/**
 * URL pública de la plataforma (`NEXT_PUBLIC_APP_URL`, en producción `https://stock.runaforge.app`).
 * El regreso de OAuth y el webhook van siempre aquí, nunca al dominio propio de una bodega: es la
 * única URL registrada en la aplicación de Mercado Pago.
 */
export function platformBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || "https://stock.runaforge.app").replace(/\/+$/, "");
}

export function callbackUrl(provider: string): string {
  return `${platformBaseUrl()}/api/payments/${provider}/callback`;
}

export function webhookUrl(provider: string, workspaceId: string, locationId: string): string {
  const url = new URL(`${platformBaseUrl()}/api/payments/${provider}/webhook`);
  url.searchParams.set("w", workspaceId);
  url.searchParams.set("l", locationId);
  return url.toString();
}

function isLocalHost(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname.endsWith(".localhost");
}

/**
 * A dónde regresar después de conectar: sólo a la plataforma o a un dominio propio ACTIVO de esa
 * misma bodega (nunca a otro sitio: sería un redirect abierto). Cualquier otra cosa cae en
 * `fallback`.
 */
export async function safeReturnTo(
  db: Firestore,
  workspaceId: string,
  raw: string | null | undefined,
  fallback: string,
): Promise<string> {
  if (!raw) return fallback;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return fallback;
  }
  const production = process.env.NODE_ENV === "production";
  const local = isLocalHost(url.hostname);
  if (local ? production && !process.env.FIRESTORE_EMULATOR_HOST : url.protocol !== "https:") {
    return fallback;
  }
  if (local) return url.toString();
  const platformHost = new URL(platformBaseUrl()).hostname;
  if (url.hostname === platformHost || PLATFORM_HOSTNAMES.includes(url.hostname)) {
    return url.toString();
  }
  const domain = (await db.collection("domains").doc(url.hostname).get()).data();
  if (domain?.status === "active" && domain.workspaceId === workspaceId) return url.toString();
  return fallback;
}

/** Agrega `?pago=…` (y el motivo) a la URL de regreso. */
export function withResult(returnTo: string, result: string, reason?: string): string {
  const url = new URL(returnTo);
  url.searchParams.set("pago", result);
  if (reason) url.searchParams.set("motivo", reason);
  return url.toString();
}

/**
 * A dónde regresa el cliente después de pagar: el seguimiento de su pedido en el dominio propio
 * de la bodega si tiene uno activo (ahí la conoce), si no en la plataforma. Sin ticket, la tienda.
 */
export async function customerReturnUrl(
  db: Firestore,
  input: { workspaceId: string; slug: string; ticketId: string | null },
): Promise<string> {
  const found = await db
    .collection("domains")
    .where("workspaceId", "==", input.workspaceId)
    .where("status", "==", "active")
    .limit(1)
    .get()
    .catch(() => null);
  const host = found?.docs[0]?.id;
  if (host) return input.ticketId ? `https://${host}/pedido/${input.ticketId}` : `https://${host}/`;
  const base = `${platformBaseUrl()}/${input.slug}`;
  return input.ticketId ? `${base}/pedido/${input.ticketId}` : base;
}
