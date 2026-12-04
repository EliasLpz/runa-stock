"use client";

import { useCallback, useEffect, useState } from "react";
import { requestShareToken, sharedDocPath, type SharedDocKind } from "@/entities/shared-doc";
import { useCurrentWorkspaceSlug } from "@/entities/session";
import { useOrigin } from "@/shared/hooks/useOrigin";

/**
 * Enlace público del documento (D-20.1). Si el documento ya trae `shareToken` no pide nada; si no,
 * con `eager` lo pide al montarse (el detalle), para que el botón ya lleve el enlace al tocarlo y
 * el navegador no bloquee la ventana. En una fila de tabla se pide al tocar (`resolveUrl`).
 */
export function useShareLink(input: {
  workspaceId: string;
  kind: SharedDocKind;
  docId: string;
  shareToken: string | null;
  /** Quien mira puede pedir el enlace (vende en la ubicación) y el documento se comparte. */
  enabled: boolean;
  eager?: boolean;
}): { url: string | null; resolveUrl: () => Promise<string | null> } {
  const { workspaceId, kind, docId, shareToken, enabled, eager = false } = input;
  const origin = useOrigin();
  const slug = useCurrentWorkspaceSlug();
  const [requested, setRequested] = useState<{ docId: string; token: string } | null>(null);
  const token = shareToken ?? (requested?.docId === docId ? requested.token : null);
  const toUrl = useCallback(
    (value: string) => (origin && slug ? `${origin}${sharedDocPath(slug, value)}` : null),
    [origin, slug],
  );

  useEffect(() => {
    if (!enabled || !eager || token) return;
    let cancelled = false;
    requestShareToken({ workspaceId, kind, docId })
      .then((value) => {
        if (!cancelled) setRequested({ docId, token: value });
      })
      // Sin enlace el mensaje sale igual, sin el renglón del enlace ("avisa y no bloquea").
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [enabled, eager, token, workspaceId, kind, docId]);

  const resolveUrl = useCallback(async () => {
    if (token) return toUrl(token);
    if (!enabled) return null;
    try {
      const value = await requestShareToken({ workspaceId, kind, docId });
      setRequested({ docId, token: value });
      return toUrl(value);
    } catch {
      return null;
    }
  }, [token, toUrl, enabled, workspaceId, kind, docId]);

  return { url: token ? toUrl(token) : null, resolveUrl };
}
