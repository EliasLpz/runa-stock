"use client";

import { Clock, MessageCircle } from "lucide-react";
import { useState } from "react";
import {
  cancelInvite,
  ConfirmRemoveButton,
  EditAccessDialog,
  InviteMemberDialog,
  removeMember,
  useTeam,
  type EditableLocation,
} from "@/features/team";
import { useBranches } from "@/entities/branch";
import {
  LOCATION_ROLE_LABELS,
  MAIN_LOCATION_ID,
  useActiveLocation,
  type LocationAccess,
} from "@/entities/location";
import { useCurrentUserId, useCurrentWorkspaceId } from "@/entities/session";
import { useWorkspace } from "@/entities/workspace";
import { usePagination } from "@/shared/hooks/usePagination";
import { matchesSearch } from "@/shared/lib/text";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { PaginationBar } from "@/shared/ui/pagination-bar";
import { SearchInput } from "@/shared/ui/search-input";
import { Skeleton } from "@/shared/ui/skeleton";
import { whatsAppHref } from "@/shared/lib/whatsapp";

const dateFormatter = new Intl.DateTimeFormat("es-MX", { dateStyle: "medium" });

function AccessChips({
  access,
  nameOf,
  suspended = [],
}: {
  access: LocationAccess;
  nameOf: (id: string) => string;
  suspended?: string[];
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {Object.entries(access).map(([locationId, role]) => (
        <Badge
          key={locationId}
          variant={suspended.includes(locationId) ? "destructive" : "secondary"}
        >
          {nameOf(locationId)} · {LOCATION_ROLE_LABELS[role]}
        </Badge>
      ))}
    </div>
  );
}

/** Equipo de la bodega. Un admin de punto ve y administra sólo su punto (lo filtra el servidor). */
export function TeamPanel() {
  const uid = useCurrentUserId();
  const workspaceId = useCurrentWorkspaceId();
  const { workspace } = useWorkspace(workspaceId);
  const { options } = useActiveLocation();
  const { data, isLoading, error } = useTeam(workspaceId);
  const { branches } = useBranches(data?.canManageAll ? workspaceId : null);

  const nameOf = (locationId: string) => {
    if (locationId === MAIN_LOCATION_ID) return "Bodega principal";
    return (
      branches.find((branch) => branch.id === locationId)?.name ??
      options.find((option) => option.locationId === locationId)?.name ??
      "Punto"
    );
  };
  // Buscar y paginar (Ajustes 8): con muchos puntos, el equipo pasa de una pantalla.
  const [search, setSearch] = useState("");
  const accessText = (access: LocationAccess) =>
    Object.entries(access).flatMap(([locationId, role]) => [
      nameOf(locationId),
      LOCATION_ROLE_LABELS[role],
    ]);
  const members = (data?.members ?? []).filter((member) =>
    matchesSearch(search, [member.displayName, member.email, ...accessText(member.access)]),
  );
  const invites = (data?.invites ?? []).filter((invite) =>
    matchesSearch(search, [invite.email, ...accessText(invite.access)]),
  );
  const memberPages = usePagination(members, undefined, search);
  const invitePages = usePagination(invites, undefined, search);
  const editable: EditableLocation[] = (data?.adminLocations ?? []).map((locationId) => ({
    locationId,
    name: nameOf(locationId),
  }));

  function shareInvite(email: string) {
    const message = `Te invité a ${workspace?.name ?? "mi bodega"} en Runa Stock. Entra con ${email} (con Google o con ese correo) en ${window.location.origin}/login`;
    window.open(whatsAppHref(null, message), "_blank", "noopener");
  }

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Equipo</h1>
          <p className="text-sm text-muted-foreground">
            Quién trabaja dónde y con qué rol. Una persona puede estar en varias ubicaciones.
          </p>
        </div>
        {editable.length > 0 && (
          <InviteMemberDialog workspaceId={workspaceId} locations={editable} />
        )}
      </div>

      {data && data.members.length + data.invites.length > 0 && (
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Nombre, correo, punto o rol"
          label="Buscar en el equipo"
        />
      )}

      {isLoading && <Skeleton className="h-40 w-full" />}
      {error && <p className="text-sm text-destructive">{error.message}</p>}

      {data && (
        <>
          <section className="flex flex-col gap-3">
            <h2 className="text-sm font-medium text-muted-foreground">
              Miembros <span className="font-mono">{members.length}</span>
            </h2>
            {members.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                {data.members.length === 0
                  ? "Aún no hay nadie más. Invita a quien te ayuda a vender o a recibir."
                  : "Nadie con esa búsqueda."}
              </p>
            ) : (
              <ul className="flex flex-col divide-y divide-border rounded-xl border border-border bg-card">
                {memberPages.pageItems.map((member) => (
                  <li
                    key={member.uid}
                    className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 flex-col gap-1.5">
                      <span className="truncate text-sm font-medium text-foreground">
                        {member.displayName ?? member.email ?? "Sin nombre"}
                      </span>
                      <AccessChips
                        access={member.access}
                        nameOf={nameOf}
                        suspended={member.suspendedLocations}
                      />
                    </div>
                    {member.uid !== uid && (
                      <div className="flex shrink-0 gap-1.5">
                        <EditAccessDialog
                          workspaceId={workspaceId}
                          member={member}
                          locations={editable}
                        />
                        <ConfirmRemoveButton
                          label="Quitar"
                          title={`¿Quitar a ${member.displayName ?? member.email ?? "esta persona"}?`}
                          description={
                            data.canManageAll
                              ? "Pierde el acceso a esta bodega de inmediato. Lo que registró se queda."
                              : "Pierde el acceso a tus ubicaciones; conserva las demás."
                          }
                          successMessage="Listo"
                          onConfirm={() => removeMember(workspaceId, member.uid)}
                        />
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <PaginationBar
              page={memberPages.page}
              pageCount={memberPages.pageCount}
              pageSize={memberPages.pageSize}
              total={memberPages.total}
              onPageChange={memberPages.setPage}
            />
          </section>

          {invites.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="text-sm font-medium text-muted-foreground">
                Invitaciones pendientes <span className="font-mono">{invites.length}</span>
              </h2>
              <ul className="flex flex-col divide-y divide-border rounded-xl border border-border bg-card">
                {invitePages.pageItems.map((invite) => {
                  const { expired } = invite;
                  return (
                    <li
                      key={invite.id}
                      className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 flex-col gap-1.5">
                        <span className="truncate text-sm font-medium text-foreground">
                          {invite.email}
                        </span>
                        <AccessChips access={invite.access} nameOf={nameOf} />
                        <span className="flex items-center gap-1 text-xs text-muted-foreground">
                          <Clock className="size-3.5" aria-hidden />
                          {expired
                            ? "Vencida"
                            : `Vence el ${dateFormatter.format(invite.expiresAt)}`}
                        </span>
                      </div>
                      <div className="flex shrink-0 gap-1.5">
                        {!expired && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => shareInvite(invite.email)}
                          >
                            <MessageCircle />
                            WhatsApp
                          </Button>
                        )}
                        <ConfirmRemoveButton
                          label="Cancelar"
                          title={`¿Cancelar la invitación a ${invite.email}?`}
                          description="El enlace deja de servir. Puedes invitar de nuevo cuando quieras."
                          successMessage="Invitación cancelada"
                          onConfirm={() => cancelInvite(workspaceId, invite.id)}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
              <PaginationBar
                page={invitePages.page}
                pageCount={invitePages.pageCount}
                pageSize={invitePages.pageSize}
                total={invitePages.total}
                onPageChange={invitePages.setPage}
              />
            </section>
          )}
        </>
      )}
    </div>
  );
}
