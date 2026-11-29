"use client";

import { useSubscription } from "@/shared/hooks/useSubscription";
import { subscribeContacts } from "../api/contacts";
import type { Contact } from "../model/schema";

const EMPTY: Contact[] = [];

/** Contactos del directorio. Pasa `null` cuando la cuenta no los puede leer. */
export function useContacts(workspaceId: string | null) {
  const { data, isLoading, error } = useSubscription(
    workspaceId ? `workspaces/${workspaceId}/contacts` : null,
    (onChange, onError) => subscribeContacts(workspaceId ?? "", onChange, onError),
    EMPTY,
    "useContacts",
  );
  return { contacts: data, isLoading, error };
}
