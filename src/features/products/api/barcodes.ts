import type { Product } from "@/entities/product";
import { ApiError, authedFetch } from "@/shared/api/authed-fetch";

export async function changeProductBarcode(
  workspaceId: string,
  productId: string,
  code: string,
  action: "assign" | "release",
): Promise<string[]> {
  const result = await authedFetch<{ barcodes: string[] }>("/api/catalog/barcodes", {
    method: "POST",
    body: JSON.stringify({ workspaceId, productId, code, action }),
  });
  return result.barcodes;
}

export type LookupResponse = { product: Product; directPriceCents?: number | null };

/** Producto dueño de un código, o `null` si el código está libre. */
export async function lookupProductByCode(
  workspaceId: string,
  code: string,
): Promise<LookupResponse | null> {
  const params = new URLSearchParams({ workspaceId, code });
  try {
    return await authedFetch<LookupResponse>(`/api/catalog/lookup?${params.toString()}`);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}
