import { getMessaging, isSupported, type Messaging } from "firebase/messaging";
import { firebaseApp } from "@/shared/api/firebase";

/**
 * Cliente de FCM, memoizado (patrón de Runa Forge). `isSupported()` descarta el servidor, los
 * navegadores sin Push API y los modos privados sin IndexedDB.
 */
let messagingPromise: Promise<Messaging | null> | null = null;

export function getMessagingClient(): Promise<Messaging | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  messagingPromise ??= isSupported()
    .then((supported) => (supported ? getMessaging(firebaseApp) : null))
    .catch(() => null);
  return messagingPromise;
}

/** Llave pública VAPID de Firebase (Configuración del proyecto → Cloud Messaging → Web Push). */
export function pushVapidKey(): string | null {
  return process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY || null;
}
