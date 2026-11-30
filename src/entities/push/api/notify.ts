import { auth } from "@/shared/api/firebase";

/**
 * Pide al servidor el aviso de algo que se escribió directo en Firestore (pedido de la tienda,
 * solicitud y su respuesta). No espera ni falla: el aviso es secundario a lo que ya se guardó.
 */
export function requestPushNotice(
  workspaceId: string,
  event: "ticket" | "ticket-status" | "request" | "request-answered",
  id: string,
): void {
  void (async () => {
    try {
      const headers = new Headers({ "Content-Type": "application/json" });
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      if (token) headers.set("Authorization", `Bearer ${token}`);
      await fetch("/api/push/notify", {
        method: "POST",
        headers,
        body: JSON.stringify({ workspaceId, event, id }),
        keepalive: true,
      });
    } catch {
      // Silencioso a propósito.
    }
  })();
}
