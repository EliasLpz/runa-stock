import type { Condition } from "@/entities/inventory";
import { authedFetch } from "@/shared/api/authed-fetch";

export type AvailabilityItem = {
  productId: string;
  name: string;
  category: string | null;
  condition: Condition;
  qty: number;
};

/** Lo que hay en la principal, sólo cantidades (D-11.2). */
export async function fetchAvailability(workspaceId: string): Promise<AvailabilityItem[]> {
  const result = await authedFetch<{ items: AvailabilityItem[] }>(
    `/api/inventory/availability?workspaceId=${encodeURIComponent(workspaceId)}`,
  );
  return result.items;
}
