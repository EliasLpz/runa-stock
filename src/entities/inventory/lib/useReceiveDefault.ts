"use client";

import { receiveDefaultFrom, type ReceiveDefault } from "../model/schema";
import { useWorkspace } from "@/entities/workspace";

/** Con qué entra lo recibido en esta bodega (Fase 26, D-26.3): Nuevo o Bueno. */
export function useReceiveDefault(workspaceId: string | null): ReceiveDefault {
  const { workspace } = useWorkspace(workspaceId);
  return receiveDefaultFrom(workspace?.settings);
}
