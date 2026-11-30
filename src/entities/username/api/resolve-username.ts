import { doc, getDoc } from "firebase/firestore";
import { firestore } from "@/shared/api/firebase";

/** Lectura directa por doc id (Fase 60.1): 1 read, sin query ni índice — reemplaza el
 * `where("username","==",x)+limit(1)` que antes usaba `storefronts`, no determinista ante
 * duplicados. */
export async function resolveUsernameOwner(slug: string): Promise<string | null> {
  const snapshot = await getDoc(doc(firestore, "usernames", slug));
  if (!snapshot.exists()) return null;
  const ownerId = snapshot.data().ownerId;
  return typeof ownerId === "string" ? ownerId : null;
}
