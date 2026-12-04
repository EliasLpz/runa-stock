import type { ReceiveDefault } from "@/entities/inventory";
import { authedFetch } from "@/shared/api/authed-fetch";

/** Con qué entra lo recibido en toda la bodega (Fase 26, D-26.3). */
export function saveReceiveDefault(workspaceId: string, receiveCondition: ReceiveDefault) {
  return authedFetch<{ ok: true }>("/api/workspace/receive-condition", {
    method: "POST",
    body: JSON.stringify({ workspaceId, receiveCondition }),
  });
}
