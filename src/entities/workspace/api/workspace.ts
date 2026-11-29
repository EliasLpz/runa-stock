import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  updateDoc,
  type Unsubscribe,
} from "firebase/firestore";
import { firestore } from "@/shared/api/firebase";
import {
  buildNewWorkspace,
  initialWorkspaceStatus,
  workspaceSchema,
  type Workspace,
} from "../model/schema";

function getWorkspaceDocRef(workspaceId: string) {
  return doc(firestore, "workspaces", workspaceId);
}

export function parseWorkspace(
  workspaceId: string,
  data: Record<string, unknown> | undefined,
): Workspace | null {
  if (!data) return null;
  const parsed = workspaceSchema.safeParse({ ...data, workspaceId });
  return parsed.success ? parsed.data : null;
}

/**
 * Crea la bodega propia (`workspaces/{uid}`) si no existe. Nace `pending` salvo que el super admin
 * haya apagado `requireWorkspaceApproval` (D-9); la regla de creación hace la misma cuenta contra
 * `appConfig/featureFlags`, así que un cliente que mande `active` con el flag encendido es
 * rechazado. Una bodega existente no se toca: su estado sólo lo cambia el servidor.
 */
export async function ensureWorkspace(input: {
  uid: string;
  username: string;
  name: string;
  requireWorkspaceApproval: boolean;
}): Promise<void> {
  const ref = getWorkspaceDocRef(input.uid);
  const snapshot = await getDoc(ref);
  if (snapshot.exists()) return;

  await setDoc(
    ref,
    buildNewWorkspace({
      uid: input.uid,
      username: input.username,
      name: input.name,
      status: initialWorkspaceStatus(input.requireWorkspaceApproval),
    }),
  );
}

/** Estado de la bodega propia (`null` si no existe). Para el dueño: su regla lo permite. */
export async function getOwnWorkspaceStatus(workspaceId: string): Promise<string | null> {
  const snapshot = await getDoc(getWorkspaceDocRef(workspaceId));
  const status = snapshot.data()?.status;
  return snapshot.exists() ? (typeof status === "string" ? status : "pending") : null;
}

/** ¿Existe la bodega? Para el dueño: su regla de lectura lo permite aunque no exista. */
export async function workspaceExists(workspaceId: string): Promise<boolean> {
  return (await getDoc(getWorkspaceDocRef(workspaceId))).exists();
}

export function subscribeWorkspace(
  workspaceId: string,
  onChange: (workspace: Workspace | null) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    getWorkspaceDocRef(workspaceId),
    (snapshot) => onChange(parseWorkspace(workspaceId, snapshot.data())),
    onError,
  );
}

/** Todas las bodegas. Sólo el super admin puede listar `workspaces` (`firestore.rules`). */
export function subscribeAllWorkspaces(
  onChange: (workspaces: Workspace[]) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    collection(firestore, "workspaces"),
    (snapshot) =>
      onChange(
        snapshot.docs
          .map((document) => parseWorkspace(document.id, document.data()))
          .filter((workspace): workspace is Workspace => workspace !== null)
          .sort((a, b) => b.createdAt - a.createdAt),
      ),
    onError,
  );
}

/** El dueño renombra su bodega (sólo `active`; lo exige la regla). */
export async function updateWorkspaceName(workspaceId: string, name: string): Promise<void> {
  await updateDoc(getWorkspaceDocRef(workspaceId), { name: name.trim(), updatedAt: Date.now() });
}
