import "server-only";
import type { Firestore } from "firebase-admin/firestore";
import { MAX_IDENTITY_CHANGES } from "@/entities/username/server";

export type IdentityFailure = { ok: false; status: number; error: string };
export type IdentityResult = { ok: true; name: string; username: string } | IdentityFailure;

const fail = (status: number, error: string): IdentityFailure => ({ ok: false, status, error });

/**
 * Cambia el nombre y el enlace de una bodega (Ajustes 5, mismo sistema que Runa Forge). Corre en
 * el servidor y en UNA transacción porque:
 *
 * - el contador sólo es un límite si el cliente no lo puede escribir;
 * - el enlace vive copiado en varios documentos (`usernames/`, `workspaces/`, `users/` del dueño,
 *   las membresías de su gente y las tiendas) y moverlos a medias partiría la bodega en dos;
 * - la unicidad del enlace exige leer `usernames/{nuevo}` y escribirlo sin ventana entre medias.
 *
 * El enlace viejo no se libera: queda como alias de la misma bodega, así los enlaces ya
 * compartidos siguen llegando y nadie más lo puede tomar. `consumesQuota: false` es el renombre
 * del super admin, que no gasta el cambio del dueño.
 */
export async function renameWorkspaceIdentity(
  db: Firestore,
  input: { workspaceId: string; name: string; username: string; consumesQuota: boolean },
): Promise<IdentityResult> {
  const workspaceRef = db.collection("workspaces").doc(input.workspaceId);
  return db.runTransaction<IdentityResult>(async (transaction) => {
    const workspaceSnapshot = await transaction.get(workspaceRef);
    const workspace = workspaceSnapshot.data();
    if (!workspace) return fail(404, "La bodega no existe");
    const ownerId = typeof workspace.ownerId === "string" ? workspace.ownerId : input.workspaceId;
    const current = typeof workspace.username === "string" ? workspace.username : "";
    const count =
      typeof workspace.identityChangeCount === "number" ? workspace.identityChangeCount : 0;
    const slugChanges = current !== input.username;
    if (!slugChanges && workspace.name === input.name) {
      return fail(409, "Ese ya es el nombre y el enlace de la bodega");
    }
    if (input.consumesQuota && count >= MAX_IDENTITY_CHANGES) {
      return fail(409, "Esta bodega ya usó su cambio de nombre y enlace. Pídelo a soporte.");
    }

    const nextRef = db.collection("usernames").doc(input.username);
    const nextSnapshot = slugChanges ? await transaction.get(nextRef) : null;
    // Volver a un alias propio es válido; lo que no, tomar el de otra bodega.
    if (nextSnapshot?.exists && nextSnapshot.data()?.ownerId !== input.workspaceId) {
      return fail(409, "Ese enlace ya lo usa otra bodega");
    }
    const currentRef = slugChanges && current ? db.collection("usernames").doc(current) : null;
    const currentSnapshot = currentRef ? await transaction.get(currentRef) : null;
    const ownerRef = db.collection("users").doc(ownerId);
    const ownerSnapshot = await transaction.get(ownerRef);
    const members = await transaction.get(workspaceRef.collection("members"));
    const memberUsers = await Promise.all(
      members.docs
        .map((member) => member.id)
        .filter((uid) => uid !== ownerId)
        .map((uid) => transaction.get(db.collection("users").doc(uid))),
    );
    const storefronts = slugChanges
      ? await transaction.get(
          db.collection("storefronts").where("workspaceId", "==", input.workspaceId),
        )
      : null;

    const now = Date.now();
    if (slugChanges) {
      const createdAt = nextSnapshot?.data()?.createdAt;
      transaction.set(nextRef, {
        username: input.username,
        ownerId: input.workspaceId,
        createdAt: typeof createdAt === "number" ? createdAt : now,
        aliasOf: null,
      });
      if (currentRef && currentSnapshot?.data()?.ownerId === input.workspaceId) {
        transaction.set(currentRef, { aliasOf: input.username }, { merge: true });
      }
      if (ownerSnapshot.exists && ownerSnapshot.data()?.username === current) {
        transaction.update(ownerRef, { username: input.username });
      }
      storefronts?.docs.forEach((document) =>
        transaction.update(document.ref, { workspaceSlug: input.username }),
      );
    }
    transaction.update(workspaceRef, {
      name: input.name,
      username: input.username,
      identityChangeCount: input.consumesQuota ? count + 1 : count,
      identityChangedAt: now,
      updatedAt: now,
    });
    // Caché de membresías de su gente: el selector de bodega enseña el nombre y el enlace nuevos.
    for (const snapshot of memberUsers) {
      const memberships = snapshot.data()?.memberships;
      if (!Array.isArray(memberships)) continue;
      const touched = memberships.some(
        (membership: Record<string, unknown>) => membership.workspaceId === input.workspaceId,
      );
      if (!touched) continue;
      transaction.update(snapshot.ref, {
        memberships: memberships.map((membership: Record<string, unknown>) =>
          membership.workspaceId === input.workspaceId
            ? { ...membership, workspaceName: input.name, workspaceUsername: input.username }
            : membership,
        ),
      });
    }
    return { ok: true, name: input.name, username: input.username };
  });
}

/** Le repone al dueño su cambio de nombre y enlace (super admin). */
export async function resetIdentityChanges(db: Firestore, workspaceId: string): Promise<boolean> {
  const ref = db.collection("workspaces").doc(workspaceId);
  if (!(await ref.get()).exists) return false;
  await ref.update({ identityChangeCount: 0 });
  return true;
}
