import "server-only";
import type { Firestore } from "firebase-admin/firestore";
import {
  parseFeatureOverrides,
  parseFeaturePilots,
  type FeatureOverrides,
  type PilotableFlagKey,
} from "@/entities/feature-flags/model/feature-flags";
import { MAIN_LOCATION_ID, type LocationAccess, type LocationRole } from "@/entities/location";

/** Punto de entrada **sólo de servidor** (FIX-2018). */
export { INVITE_EXPIRY_MS, inviteDocId } from "./model/schema";
export { inviteEmail } from "./lib/invite-email";

export type WorkspaceActor = {
  uid: string;
  isOwner: boolean;
  isPlatformAdmin: boolean;
  /** Fase 19: módulos que el super admin le apagó a esta cuenta (crudos, de `users/{uid}`). */
  blockedModules: string[];
  /** Acceso efectivo por ubicación. El dueño y el super admin no lo usan: son admin en todo. */
  access: LocationAccess;
  suspendedLocations: string[];
  workspace: {
    status: string;
    name: string;
    username: string;
    ownerId: string;
    /** Banderas propias de la bodega (Fase 15); las rutas las resuelven sobre la global. */
    featureOverrides: FeatureOverrides;
    /** Banderas en las que la bodega es piloto (Fase 18, D-18.1). */
    featurePilots: PilotableFlagKey[];
  };
};

/**
 * Quién llama, visto desde una bodega: dueño, super admin o miembro con su acceso. `null` si la
 * bodega no existe. Un miembro de una bodega no activa no tiene acceso efectivo (`access` vacío).
 */
export async function loadWorkspaceActor(
  db: Firestore,
  workspaceId: string,
  user: { uid: string; isPlatformAdmin: boolean; blockedModules?: string[] },
): Promise<WorkspaceActor | null> {
  const workspaceRef = db.collection("workspaces").doc(workspaceId);
  const workspaceSnapshot = await workspaceRef.get();
  if (!workspaceSnapshot.exists) return null;
  const data = workspaceSnapshot.data() ?? {};
  const workspace = {
    status: String(data.status ?? "pending"),
    name: String(data.name ?? ""),
    username: String(data.username ?? ""),
    ownerId: String(data.ownerId ?? workspaceId),
    featureOverrides: parseFeatureOverrides(data.featureOverrides),
    featurePilots: parseFeaturePilots(data.featurePilots),
  };

  const isOwner = user.uid === workspaceId;
  let access: LocationAccess = {};
  let suspendedLocations: string[] = [];
  if (!isOwner) {
    const member = (await workspaceRef.collection("members").doc(user.uid).get()).data();
    if (member?.status === "active" && member.access && typeof member.access === "object") {
      access = member.access as LocationAccess;
      suspendedLocations = Array.isArray(member.suspendedLocations)
        ? (member.suspendedLocations as string[])
        : [];
    }
  }

  return {
    uid: user.uid,
    isOwner,
    isPlatformAdmin: user.isPlatformAdmin,
    blockedModules: user.blockedModules ?? [],
    access,
    suspendedLocations,
    workspace,
  };
}

/** Dueño, super admin o admin de la bodega principal: administra todo el equipo y los puntos. */
export function isMainAdmin(actor: WorkspaceActor): boolean {
  return (
    actor.isOwner ||
    actor.isPlatformAdmin ||
    (actor.access[MAIN_LOCATION_ID] === "admin" &&
      !actor.suspendedLocations.includes(MAIN_LOCATION_ID))
  );
}

/**
 * Rol efectivo en una ubicación, igual que `roleAt` de `firestore.rules`: dueño y super admin son
 * admin en todo; una ubicación suspendida no da rol. No mira el estado de la bodega: eso lo valida
 * cada ruta (`actor.workspace.status`).
 */
export function roleAtLocation(actor: WorkspaceActor, locationId: string): LocationRole | null {
  if (actor.isOwner || actor.isPlatformAdmin) return "admin";
  if (actor.suspendedLocations.includes(locationId)) return null;
  return actor.access[locationId] ?? null;
}

/** Ubicaciones donde el actor es admin (y no están suspendidas). */
export function adminLocationsOf(actor: WorkspaceActor, allLocations: string[]): string[] {
  if (isMainAdmin(actor)) return allLocations;
  return Object.entries(actor.access)
    .filter(([location, role]) => role === "admin" && !actor.suspendedLocations.includes(location))
    .map(([location]) => location);
}

export type WorkspaceLocations = {
  /** `main` + puntos no archivados: donde se puede dar acceso. */
  assignable: string[];
  /** Puntos suspendidos o archivados: cortan el acceso de quien sólo esté ahí. */
  cut: string[];
};

export async function loadWorkspaceLocations(
  db: Firestore,
  workspaceId: string,
): Promise<WorkspaceLocations> {
  const branches = await db.collection("workspaces").doc(workspaceId).collection("branches").get();
  const assignable = [MAIN_LOCATION_ID];
  const cut: string[] = [];
  for (const branch of branches.docs) {
    const status = branch.data()?.status;
    if (status !== "archived") assignable.push(branch.id);
    if (status === "suspended" || status === "archived") cut.push(branch.id);
  }
  return { assignable, cut };
}

/** Reescribe la caché `users/{uid}.memberships` para una bodega: la quita y, si se pasa `entry`,
 * la vuelve a poner con los datos al día. Se lee y se escribe el arreglo completo porque
 * `arrayRemove` exige el objeto idéntico y el nombre de la bodega pudo cambiar. */
export async function syncMembershipCache(
  db: Firestore,
  uid: string,
  workspaceId: string,
  entry: { workspaceName: string; workspaceUsername: string } | null,
): Promise<void> {
  const userRef = db.collection("users").doc(uid);
  const snapshot = await userRef.get();
  if (!snapshot.exists) return;
  const current = Array.isArray(snapshot.data()?.memberships)
    ? (snapshot.data()?.memberships as Array<Record<string, unknown>>)
    : [];
  const next = current.filter((membership) => membership.workspaceId !== workspaceId);
  if (entry) next.push({ workspaceId, ...entry, status: "active" });
  await userRef.update({ memberships: next });
}

/** Nombre congelado del actor para movimientos y bitácoras: nombre visible, si no el correo. */
export async function loadActorName(db: Firestore, uid: string): Promise<string | null> {
  const data = (await db.collection("users").doc(uid).get()).data();
  if (typeof data?.displayName === "string" && data.displayName) return data.displayName;
  if (typeof data?.email === "string" && data.email) return data.email;
  return null;
}
