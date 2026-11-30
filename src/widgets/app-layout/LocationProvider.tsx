"use client";

import { MapPinOff } from "lucide-react";
import { useEffect } from "react";
import { LogoutButton } from "@/features/auth";
import { useActiveLocationStore } from "@/entities/location";
import { useCurrentUserId, useCurrentWorkspaceId } from "@/entities/session";
import { isPlatformAdmin, useUserProfile } from "@/entities/user";
import { useWorkspace } from "@/entities/workspace";
import { FullScreenLoader } from "@/shared/ui/full-screen-loader";
import { StatusScreen } from "@/shared/ui/status-screen";
import { useLocationOptions } from "./useLocationOptions";

/** Publica las ubicaciones de la cuenta y la activa (D-2.3) antes de montar el panel. */
export function LocationProvider({ children }: { children: React.ReactNode }) {
  const uid = useCurrentUserId();
  const workspaceId = useCurrentWorkspaceId();
  const { profile } = useUserProfile(uid);
  const { workspace } = useWorkspace(workspaceId);
  const { options, isLoading } = useLocationOptions({
    workspaceId,
    workspaceName: workspace?.name ?? "Bodega",
    uid,
    isPlatformAdmin: isPlatformAdmin(profile),
  });
  const setOptions = useActiveLocationStore((state) => state.setOptions);
  const reset = useActiveLocationStore((state) => state.reset);
  // `options` es un arreglo nuevo en cada render: se compara por contenido.
  const signature = JSON.stringify(options);
  const ready = useActiveLocationStore(
    (state) => state.workspaceId === workspaceId && JSON.stringify(state.options) === signature,
  );
  const locationId = useActiveLocationStore((state) => state.locationId);

  useEffect(() => {
    if (!isLoading) setOptions(workspaceId, JSON.parse(signature) as typeof options, null);
  }, [isLoading, signature, setOptions, workspaceId]);
  useEffect(() => reset, [reset]);

  if (isLoading || !ready) return <FullScreenLoader label="Cargando tus ubicaciones…" />;

  if (!locationId) {
    return (
      <StatusScreen
        icon={MapPinOff}
        title="Sin ubicaciones activas"
        description="No tienes acceso a ninguna ubicación activa de esta bodega. Si te suspendieron un punto, pide a la bodega que te dé acceso a otro."
      >
        <LogoutButton />
      </StatusScreen>
    );
  }

  return children;
}
