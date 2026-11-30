import { doc, onSnapshot } from "firebase/firestore";
import { authedFetch } from "@/shared/api/authed-fetch";
import { firestore } from "@/shared/api/firebase";
import {
  storefrontId,
  storefrontSchema,
  type Storefront,
  type StorefrontCondition,
} from "../model/schema";

/** La configuración de la tienda de una ubicación (la lee su gente; la escribe `/api/storefront`). */
export function subscribeStorefront(
  workspaceId: string,
  locationId: string,
  onChange: (storefront: Storefront | null) => void,
  onError: (error: Error) => void,
): () => void {
  const id = storefrontId(workspaceId, locationId);
  return onSnapshot(
    doc(firestore, "storefronts", id),
    (snapshot) => {
      const parsed = snapshot.exists()
        ? storefrontSchema.safeParse({ ...snapshot.data(), id })
        : null;
      onChange(parsed?.success ? parsed.data : null);
    },
    onError,
  );
}

/** Prende o apaga productos en la tienda de una ubicación (`POST /api/storefront/items`). */
export function setStorefrontItems(
  workspaceId: string,
  locationId: string,
  productIds: string[],
  published: boolean,
  /** La calidad (Ajustes 9); sin ella, el producto entero. */
  condition: StorefrontCondition | null = null,
): Promise<{ storefrontId: string; updated: number }> {
  return authedFetch("/api/storefront/items", {
    method: "POST",
    body: JSON.stringify({ workspaceId, items: { locationId, productIds, published, condition } }),
  });
}
