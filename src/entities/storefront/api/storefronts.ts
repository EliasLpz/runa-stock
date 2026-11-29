import { doc, onSnapshot } from "firebase/firestore";
import { firestore } from "@/shared/api/firebase";
import { storefrontId, storefrontSchema, type Storefront } from "../model/schema";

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
