"use client";

import { useBranches, useBranchesById } from "@/entities/branch";
import { MAIN_LOCATION_ID, type LocationOption, type LocationRole } from "@/entities/location";
import { useMyMembership } from "@/entities/member";

/**
 * Ubicaciones donde la cuenta puede trabajar en esta bodega, con su rol en cada una:
 * - dueño y super admin: la principal y todos los puntos no archivados, como admin.
 * - miembro: lo que diga `access`, menos lo suspendido (`suspendedLocations`).
 */
export function useLocationOptions(input: {
  workspaceId: string;
  workspaceName: string;
  uid: string;
  isPlatformAdmin: boolean;
}): { options: LocationOption[]; isLoading: boolean } {
  const { workspaceId, workspaceName, uid, isPlatformAdmin } = input;
  const isOwner = workspaceId === uid;
  const { member, isLoading: isMemberLoading } = useMyMembership(workspaceId, uid);

  const memberAccess = Object.entries(member?.access ?? {}).filter(
    ([location]) => !member?.suspendedLocations.includes(location),
  ) as Array<[string, LocationRole]>;
  const isFull = isOwner || (isPlatformAdmin && !member);
  const canListBranches =
    isFull || memberAccess.some(([location]) => location === MAIN_LOCATION_ID);

  const listed = useBranches(canListBranches ? workspaceId : null);
  const memberBranchIds = canListBranches
    ? []
    : memberAccess
        .map(([location]) => location)
        .filter((location) => location !== MAIN_LOCATION_ID);
  const byId = useBranchesById(workspaceId, memberBranchIds);
  const branches = canListBranches ? listed.branches : byId.branches;
  const nameOf = (locationId: string) =>
    locationId === MAIN_LOCATION_ID
      ? `${workspaceName} · principal`
      : (branches.find((branch) => branch.id === locationId)?.name ?? "Punto");

  const isLoading = isMemberLoading || (canListBranches ? listed.isLoading : byId.isLoading);

  if (isFull) {
    const options: LocationOption[] = [
      { locationId: MAIN_LOCATION_ID, name: nameOf(MAIN_LOCATION_ID), role: "admin" },
      ...branches
        .filter((branch) => branch.status !== "archived")
        .map((branch) => ({ locationId: branch.id, name: branch.name, role: "admin" as const })),
    ];
    return { options, isLoading };
  }

  const options = memberAccess
    .filter(
      ([location]) =>
        location === MAIN_LOCATION_ID ||
        branches.some((branch) => branch.id === location && branch.status === "active"),
    )
    .map(([locationId, role]) => ({ locationId, name: nameOf(locationId), role }))
    .sort((a, b) =>
      a.locationId === MAIN_LOCATION_ID
        ? -1
        : b.locationId === MAIN_LOCATION_ID
          ? 1
          : a.name.localeCompare(b.name, "es"),
    );
  return { options, isLoading };
}
