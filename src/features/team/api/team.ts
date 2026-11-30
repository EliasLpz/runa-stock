"use client";

import { useQuery } from "@tanstack/react-query";
import type { LocationAccess } from "@/entities/location";
import { authedFetch } from "@/shared/api/authed-fetch";
import { queryClient } from "@/shared/api/query-client";

export type TeamMemberRow = {
  uid: string;
  email: string | null;
  displayName: string | null;
  access: LocationAccess;
  suspendedLocations: string[];
  joinedAt: number;
};

export type TeamInviteRow = {
  id: string;
  email: string;
  access: LocationAccess;
  invitedAt: number;
  expiresAt: number;
  /** Lo calcula el servidor (la UI no lee el reloj al renderizar). */
  expired: boolean;
};

export type TeamSnapshot = {
  members: TeamMemberRow[];
  invites: TeamInviteRow[];
  /** Ubicaciones que quien consulta puede administrar. */
  adminLocations: string[];
  /** Dueño, super admin o admin de la bodega principal. */
  canManageAll: boolean;
};

const teamKey = (workspaceId: string) => ["team", workspaceId];

/** Equipo visible para quien consulta (lo filtra el servidor: un admin de punto ve su punto). */
export function useTeam(workspaceId: string) {
  return useQuery({
    queryKey: teamKey(workspaceId),
    queryFn: () =>
      authedFetch<TeamSnapshot>(
        `/api/workspace/members?workspaceId=${encodeURIComponent(workspaceId)}`,
      ),
  });
}

async function mutate(workspaceId: string, request: Promise<unknown>) {
  await request;
  await queryClient.invalidateQueries({ queryKey: teamKey(workspaceId) });
}

/** Qué pasó con el correo de la invitación (F2-5): `skipped` es sin llave de Resend o tope diario. */
export type InviteEmailStatus = "sent" | "skipped" | "failed";

export async function inviteMember(
  workspaceId: string,
  email: string,
  access: LocationAccess,
): Promise<InviteEmailStatus> {
  const result = await authedFetch<{ emailStatus?: InviteEmailStatus }>("/api/workspace/members", {
    method: "POST",
    body: JSON.stringify({ workspaceId, email, access }),
  });
  await queryClient.invalidateQueries({ queryKey: teamKey(workspaceId) });
  return result.emailStatus ?? "skipped";
}

export function updateMemberAccess(workspaceId: string, memberId: string, access: LocationAccess) {
  return mutate(
    workspaceId,
    authedFetch("/api/workspace/members", {
      method: "PATCH",
      body: JSON.stringify({ workspaceId, memberId, access }),
    }),
  );
}

export function removeMember(workspaceId: string, memberId: string) {
  const params = new URLSearchParams({ workspaceId, memberId });
  return mutate(workspaceId, authedFetch(`/api/workspace/members?${params}`, { method: "DELETE" }));
}

export function cancelInvite(workspaceId: string, inviteId: string) {
  const params = new URLSearchParams({ workspaceId, inviteId });
  return mutate(workspaceId, authedFetch(`/api/workspace/members?${params}`, { method: "DELETE" }));
}
