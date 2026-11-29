import "server-only";
import { getAdminFirestore } from "@/shared/api/firebase-admin";

/**
 * La misma lectura por doc id que `resolveUsernameOwner`, pero con el **Admin SDK** (FIX-2018).
 *
 * Existe porque un Server Component no es «el navegador sin pantalla»: el SDK de cliente, corriendo
 * en Node, no lleva token de App Check —la inicialización de `firebase/config.ts` sale en cuanto
 * no hay `window`— y con App Check en enforce Firestore rechaza la lectura aunque
 * `usernames/{slug}` sea público. El Admin SDK no pasa por App Check ni por las reglas, que es
 * exactamente lo que una lectura pública de servidor necesita.
 *
 * `null` también cuando el Admin SDK no está configurado (sin `projectId`): la superficie pública
 * degrada a «bodega no encontrada», igual que con un enlace roto, en vez de tirar la página.
 */
export async function resolveUsernameOwnerOnServer(slug: string): Promise<string | null> {
  const adminFirestore = getAdminFirestore();
  if (!adminFirestore) return null;

  const snapshot = await adminFirestore.collection("usernames").doc(slug).get();
  if (!snapshot.exists) return null;
  const ownerId = snapshot.data()?.ownerId;
  return typeof ownerId === "string" ? ownerId : null;
}
