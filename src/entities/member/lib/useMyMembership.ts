"use client";

import { useEffect, useState } from "react";
import { logger } from "@/shared/lib/logger";
import { subscribeMyMembership } from "../api/member";
import type { Member } from "../model/schema";

type State = { key: string; member: Member | null; isLoading: boolean };

/** Mi documento de miembro en la bodega. Para el dueño (`uid === workspaceId`) no se consulta. */
export function useMyMembership(workspaceId: string, uid: string) {
  const isOwner = workspaceId === uid;
  const key = `${workspaceId}:${uid}`;
  const [state, setState] = useState<State | null>(null);

  useEffect(() => {
    if (isOwner) return;
    return subscribeMyMembership(
      workspaceId,
      uid,
      (member) => setState({ key, member, isLoading: false }),
      (error) => {
        logger.firestoreError("useMyMembership", error, {
          path: `workspaces/${workspaceId}/members/${uid}`,
        });
        setState({ key, member: null, isLoading: false });
      },
    );
  }, [isOwner, key, workspaceId, uid]);

  if (isOwner) return { member: null, isLoading: false };
  if (state?.key !== key) return { member: null, isLoading: true };
  return { member: state.member, isLoading: state.isLoading };
}
