"use client";

import { where } from "firebase/firestore";
import { useSubscription } from "@/shared/hooks/useSubscription";
import { PEOPLE_COLLECTION, subscribePeople } from "../api/people";
import type { Person } from "../model/schema";

const EMPTY: Person[] = [];

/** Todo el Directorio (sólo el admin de la principal). `null` para no leer nada. */
export function usePeople(workspaceId: string | null) {
  const { data, isLoading, error } = useSubscription(
    workspaceId ? `workspaces/${workspaceId}/${PEOPLE_COLLECTION}?*` : null,
    (onChange, onError) => subscribePeople(workspaceId ?? "", [], onChange, onError),
    EMPTY,
    "usePeople",
  );
  return { people: data, isLoading, error };
}

/** Encargados del Directorio, para elegir el de un punto (admin de la principal). */
export function useManagers(workspaceId: string | null) {
  const { data, isLoading, error } = useSubscription(
    workspaceId ? `workspaces/${workspaceId}/${PEOPLE_COLLECTION}?manager` : null,
    (onChange, onError) =>
      subscribePeople(workspaceId ?? "", [where("manager", "==", true)], onChange, onError),
    EMPTY,
    "useManagers",
  );
  return { managers: data, isLoading, error };
}
