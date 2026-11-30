"use client";

import { useSubscription } from "@/shared/hooks/useSubscription";
import { subscribeNewTicketCount, subscribeTicket, subscribeTickets } from "../api/tickets";
import type { Ticket } from "../model/schema";

const NONE: Ticket[] = [];

/** Tickets de una ubicación; `locationId` null = todos (principal). `workspaceId` null = no leer. */
export function useTickets(workspaceId: string | null, locationId: string | null) {
  const { data, isLoading, error } = useSubscription(
    workspaceId ? `workspaces/${workspaceId}/tickets?loc=${locationId ?? "*"}` : null,
    (onChange, onError) => subscribeTickets(workspaceId ?? "", locationId, onChange, onError),
    NONE,
    "useTickets",
  );
  return { tickets: data, isLoading, error };
}

export function useTicket(workspaceId: string | null, ticketId: string | null) {
  const { data, isLoading } = useSubscription<Ticket | null>(
    workspaceId && ticketId ? `workspaces/${workspaceId}/tickets/${ticketId}` : null,
    (onChange, onError) => subscribeTicket(workspaceId ?? "", ticketId ?? "", onChange, onError),
    null,
    "useTicket",
  );
  return { ticket: data, isLoading };
}

/** Tickets en "Nuevo" (el aviso del menú). `workspaceId` null = no leer. */
export function useNewTicketCount(workspaceId: string | null, locationId: string | null): number {
  const { data } = useSubscription(
    workspaceId ? `workspaces/${workspaceId}/tickets?new&loc=${locationId ?? "*"}` : null,
    (onChange, onError) =>
      subscribeNewTicketCount(workspaceId ?? "", locationId, onChange, onError),
    0,
    "useNewTicketCount",
  );
  return data;
}
