import { deleteToken, getToken, onMessage } from "firebase/messaging";
import { authedFetch } from "@/shared/api/authed-fetch";
import { logger } from "@/shared/lib/logger";
import { getMessagingClient, pushVapidKey } from "./messaging";

export type PushPermission = "granted" | "default" | "denied" | "unsupported";

/** Cómo está este dispositivo: sin llave VAPID o sin Push API cuenta como no disponible. */
export function readPushPermission(): PushPermission {
  if (!pushVapidKey() || typeof window === "undefined" || typeof Notification === "undefined") {
    return "unsupported";
  }
  if (!("serviceWorker" in navigator)) return "unsupported";
  return Notification.permission;
}

const TOKEN_STORAGE_KEY = "runa-stock:push-token";

function rememberToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Sin almacenamiento (modo privado): sólo se pierde poder desactivar sin volver a pedir.
  }
}

function rememberedToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

/**
 * Pide permiso, registra el service worker (el mismo `/sw.js` de la app instalable) y guarda el
 * token de este dispositivo en la cuenta. Si el permiso ya estaba dado no vuelve a preguntar: es
 * seguro llamarlo en cada sesión para refrescar el token.
 */
export async function enablePush(): Promise<PushPermission> {
  const vapidKey = pushVapidKey();
  if (readPushPermission() === "unsupported" || !vapidKey) return "unsupported";
  const messaging = await getMessagingClient();
  if (!messaging) return "unsupported";
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission;
  try {
    const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
    const token = await getToken(messaging, { vapidKey, serviceWorkerRegistration: registration });
    if (!token) return "unsupported";
    if (token !== rememberedToken()) {
      await authedFetch("/api/push/tokens", { method: "POST", body: JSON.stringify({ token }) });
      rememberToken(token);
    }
    return "granted";
  } catch (error) {
    logger.actionError("enablePush", error);
    return "unsupported";
  }
}

/** Deja de avisar a este dispositivo: borra el token en FCM y en la cuenta. */
export async function disablePush(): Promise<void> {
  const token = rememberedToken();
  const messaging = await getMessagingClient();
  if (messaging) await deleteToken(messaging).catch(() => false);
  if (token) {
    await authedFetch("/api/push/tokens", { method: "DELETE", body: JSON.stringify({ token }) });
  }
  rememberToken(null);
}

/** ¿Este dispositivo tiene un token guardado por esta app? */
export function hasPushToken(): boolean {
  return rememberedToken() !== null;
}

export type ForegroundPush = { title: string; body: string; url: string };

/**
 * Avisos con la app abierta y al frente: los enseña la página como toast (el service worker sólo
 * muestra la notificación nativa cuando no hay una pestaña con el foco).
 */
export async function subscribeForegroundPush(
  onReceive: (push: ForegroundPush) => void,
): Promise<() => void> {
  const messaging = await getMessagingClient();
  if (!messaging) return () => undefined;
  return onMessage(messaging, (payload) => {
    const data = payload.data ?? {};
    onReceive({ title: data.title ?? "Runa Stock", body: data.body ?? "", url: data.url ?? "/" });
  });
}
