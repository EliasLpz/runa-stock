import { authedFetch } from "@/shared/api/authed-fetch";
import type { SharedDocKind, ShareLogTarget } from "../model/schema";

/** Pide (o crea) el enlace público del documento (D-20.2). */
export async function requestShareToken(input: {
  workspaceId: string;
  kind: SharedDocKind;
  docId: string;
}): Promise<string> {
  const result = await authedFetch<{ token: string }>("/api/shared-docs", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return result.token;
}

/** Invalida el enlace vigente (admin de la ubicación). */
export async function revokeShareToken(input: {
  workspaceId: string;
  kind: SharedDocKind;
  docId: string;
}): Promise<void> {
  await authedFetch("/api/shared-docs/revoke", { method: "POST", body: JSON.stringify(input) });
}

/** Anota el envío (D-20.6). Si falla no pasa nada: el mensaje ya salió. */
export async function logShare(input: {
  workspaceId: string;
  kind: ShareLogTarget;
  docId: string;
  messageKind: string;
}): Promise<void> {
  await authedFetch("/api/share-log", { method: "POST", body: JSON.stringify(input) }).catch(
    () => undefined,
  );
}
