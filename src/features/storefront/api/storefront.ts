import type { StorefrontInput } from "@/entities/storefront";
import { authedFetch } from "@/shared/api/authed-fetch";

export function saveStorefront(workspaceId: string, storefront: StorefrontInput) {
  return authedFetch<{ storefrontId: string }>("/api/storefront", {
    method: "POST",
    body: JSON.stringify({ workspaceId, storefront }),
  });
}
