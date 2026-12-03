import "server-only";
import type { Auth } from "firebase-admin/auth";
import type { Firestore } from "firebase-admin/firestore";
import type { getAdminStorageBucket } from "@/shared/api/firebase-admin";
import { syncMembershipCache } from "@/entities/member/server";

/**
 * Borrado definitivo desde Super admin (30-nov-2026, pedido de Elias): una cuenta o una bodega
 * completa, con lo que cuelga de ellas en Firestore, Storage y Authentication.
 *
 * Lo que **no** se toca a propósito: el historial de otras bodegas. Ventas, asignaciones,
 * cotizaciones, movimientos y bitácoras guardan el nombre de quien las hizo congelado
 * (`soldByName`, `createdByName`, `actorName`…), así que siguen leyéndose igual aunque la cuenta
 * ya no exista; el uid que queda ahí sólo agrupa (reporte por vendedor).
 *
 * El orden importa para poder reintentar: lo último que se borra es el documento de la bodega, así
 * que si algo falla a medio camino la bodega sigue en la lista y volver a confirmar termina el
 * trabajo (cada paso es idempotente).
 */

type Bucket = NonNullable<ReturnType<typeof getAdminStorageBucket>>;

/** Quién es una cuenta, para enseñarla en la confirmación. */
export type AccountSummary = { uid: string; name: string | null; email: string | null };

export type WorkspaceRemovalPlan = {
  workspaceId: string;
  name: string;
  username: string;
  ownerEmail: string | null;
  /** Motivo por el que no se puede borrar; `null` si se puede. */
  blocked: string | null;
  /** Cuentas que sólo existen por esta bodega: se borran por completo. */
  deleteAccounts: AccountSummary[];
  /** Cuentas que siguen en otra bodega (o son super admin): sólo pierden esta. */
  keepAccounts: AccountSummary[];
  /** Enlaces que no se liberan (el de un dueño cuya cuenta se queda). */
  keepUsernames: string[];
};

type Profile = Record<string, unknown> | undefined;

function summary(
  uid: string,
  profile: Profile,
  fallback?: Record<string, unknown>,
): AccountSummary {
  const pick = (key: string) => {
    const value = profile?.[key] ?? fallback?.[key];
    return typeof value === "string" && value ? value : null;
  };
  return { uid, name: pick("displayName"), email: pick("email") };
}

function isPlatformAdminProfile(profile: Profile): boolean {
  return Array.isArray(profile?.roles) && (profile.roles as unknown[]).includes("admin");
}

function membershipIds(profile: Profile): string[] {
  return Array.isArray(profile?.memberships)
    ? (profile.memberships as Array<{ workspaceId?: unknown }>)
        .map((entry) => entry?.workspaceId)
        .filter((id): id is string => typeof id === "string")
    : [];
}

/**
 * Qué pasaría al borrar una bodega: se usa para la vista previa de la confirmación y, otra vez,
 * justo antes de borrar (lo que se borra es lo que dice este plan, no lo que mandó el cliente).
 * `null` si la bodega no existe.
 *
 * Una cuenta se borra sólo si, sin esta bodega, se queda sin nada: no es super admin, no tiene
 * otra membresía y no es dueña de otra bodega. Las demás sólo pierden esta bodega.
 */
export async function planWorkspaceRemoval(
  db: Firestore,
  workspaceId: string,
): Promise<WorkspaceRemovalPlan | null> {
  const ref = db.collection("workspaces").doc(workspaceId);
  const snapshot = await ref.get();
  if (!snapshot.exists) return null;
  const data = snapshot.data() ?? {};
  const ownerId = typeof data.ownerId === "string" && data.ownerId ? data.ownerId : workspaceId;

  const members = await ref.collection("members").get();
  const ownerProfile = (await db.collection("users").doc(ownerId).get()).data();

  const plan: WorkspaceRemovalPlan = {
    workspaceId,
    name: String(data.name ?? ""),
    username: String(data.username ?? ""),
    ownerEmail: summary(ownerId, ownerProfile).email,
    blocked: null,
    deleteAccounts: [],
    keepAccounts: [],
    keepUsernames: [],
  };

  if (isPlatformAdminProfile(ownerProfile)) {
    plan.blocked = "Es la bodega de un super admin: no se borra desde aquí.";
  }
  const ownerKeeps =
    isPlatformAdminProfile(ownerProfile) ||
    membershipIds(ownerProfile).some((id) => id !== workspaceId);
  if (ownerKeeps) {
    plan.keepAccounts.push(summary(ownerId, ownerProfile));
    if (typeof ownerProfile?.username === "string") plan.keepUsernames.push(ownerProfile.username);
  } else {
    plan.deleteAccounts.push(summary(ownerId, ownerProfile));
  }

  for (const member of members.docs) {
    const uid = member.id;
    if (uid === ownerId) continue;
    const profile = (await db.collection("users").doc(uid).get()).data();
    const ownsAnother = (await db.collection("workspaces").doc(uid).get()).exists;
    const keeps =
      isPlatformAdminProfile(profile) ||
      ownsAnother ||
      membershipIds(profile).some((id) => id !== workspaceId);
    (keeps ? plan.keepAccounts : plan.deleteAccounts).push(summary(uid, profile, member.data()));
  }
  return plan;
}

export type WorkspaceRemovalReport = {
  files: number;
  deletedAccounts: number;
  detachedAccounts: number;
};

/**
 * Lo que vive de la bodega fuera de las cuentas: tienda pública, invitaciones, dominios, enlaces,
 * archivos (`workspaces/{wid}/…` en Storage) y, al final, `workspaces/{wid}` con todas sus
 * subcolecciones. La comparte `npm run seed:borrar`.
 */
export async function purgeWorkspaceData(
  db: Firestore,
  bucket: Bucket | null,
  workspaceId: string,
  options: { keepUsernames?: string[] } = {},
): Promise<{ files: number }> {
  for (const collection of [
    "storefronts",
    "publicListings",
    // Fase 18: credenciales cifradas, intentos de cobro y conexiones a medias (fuera de la bodega).
    "paymentSecrets",
    "paymentIntents",
    "oauthStates",
    "invites",
    "domains",
    // Fase 20: enlaces públicos a notas y cotizaciones.
    "sharedDocs",
    // Fase 24: cruces del mínimo pendientes del correo de la mañana.
    "lowStockAlerts",
    // Fase 25: fichas de baja y de quién es cada correo de campaña.
    "marketingUnsubscribes",
    "campaignDeliveries",
  ]) {
    const docs = await db.collection(collection).where("workspaceId", "==", workspaceId).get();
    await Promise.all(docs.docs.map((document) => document.ref.delete()));
  }
  // Su enlace y los que haya estrenado al cambiarlo en Marca.
  const keep = new Set(options.keepUsernames ?? []);
  const usernames = await db.collection("usernames").where("ownerId", "==", workspaceId).get();
  await Promise.all(
    usernames.docs
      .filter((document) => !keep.has(document.id))
      .map((document) => document.ref.delete()),
  );

  let files = 0;
  if (bucket) {
    const [found] = await bucket.getFiles({ prefix: `workspaces/${workspaceId}/` });
    await Promise.all(found.map((file) => file.delete()));
    files = found.length;
  }

  const ref = db.collection("workspaces").doc(workspaceId);
  if ((await ref.get()).exists) await db.recursiveDelete(ref);
  return { files };
}

/**
 * Borra una bodega según su plan: primero las cuentas (las que se van y las que sólo pierden la
 * bodega), luego sus datos y archivos, y al final el documento de la bodega.
 */
export async function removeWorkspace(
  db: Firestore,
  auth: Auth,
  bucket: Bucket | null,
  plan: WorkspaceRemovalPlan,
): Promise<WorkspaceRemovalReport> {
  for (const account of plan.deleteAccounts) {
    await removeAccountData(db, auth, account.uid);
  }
  for (const account of plan.keepAccounts) {
    await syncMembershipCache(db, account.uid, plan.workspaceId, null);
  }
  const { files } = await purgeWorkspaceData(db, bucket, plan.workspaceId, {
    keepUsernames: plan.keepUsernames,
  });
  return {
    files,
    deletedAccounts: plan.deleteAccounts.length,
    detachedAccounts: plan.keepAccounts.length,
  };
}

export type AccountRemovalCheck =
  | { ok: true; profile: Record<string, unknown> | null; email: string | null }
  | { ok: false; status: 400 | 404 | 409; error: string };

/**
 * Si una cuenta se puede borrar sola (Super admin → Cuentas). No: uno mismo, otro super admin, ni
 * el dueño de una bodega (esa se borra con su bodega, para que no quede una bodega sin dueño).
 */
export async function checkAccountRemoval(
  db: Firestore,
  auth: Auth,
  uid: string,
  actorUid: string,
): Promise<AccountRemovalCheck> {
  if (uid === actorUid) {
    return { ok: false, status: 400, error: "No puedes eliminar tu propia cuenta" };
  }
  const profile = (await db.collection("users").doc(uid).get()).data() ?? null;
  const authUser = await auth.getUser(uid).catch(() => null);
  if (!profile && !authUser) {
    return { ok: false, status: 404, error: "La cuenta no existe" };
  }
  if (isPlatformAdminProfile(profile ?? undefined)) {
    return { ok: false, status: 409, error: "No se puede eliminar a un super admin" };
  }
  const owned = await db.collection("workspaces").doc(uid).get();
  if (owned.exists) {
    const name = String(owned.data()?.name ?? "");
    return {
      ok: false,
      status: 409,
      error: `Esta cuenta es dueña de la bodega "${name}": se elimina junto con su bodega.`,
    };
  }
  const email = (typeof profile?.email === "string" && profile.email) || authUser?.email || null;
  return { ok: true, profile, email };
}

/**
 * Borra una cuenta por completo: su lugar en cada bodega donde trabaja, las invitaciones
 * pendientes a su correo, su enlace, su perfil y su acceso en Authentication. No revisa si se
 * puede: eso es `checkAccountRemoval` (o el plan de la bodega).
 */
export async function removeAccountData(db: Firestore, auth: Auth, uid: string): Promise<void> {
  const userRef = db.collection("users").doc(uid);
  const profile = (await userRef.get()).data();
  const authUser = await auth.getUser(uid).catch(() => null);
  const email = (
    (typeof profile?.email === "string" && profile.email) ||
    authUser?.email ||
    ""
  ).toLowerCase();

  for (const workspaceId of membershipIds(profile)) {
    await db.collection("workspaces").doc(workspaceId).collection("members").doc(uid).delete();
  }
  if (email) {
    const invites = await db.collection("invites").where("email", "==", email).get();
    await Promise.all(invites.docs.map((document) => document.ref.delete()));
  }
  const usernames = await db.collection("usernames").where("ownerId", "==", uid).get();
  await Promise.all(usernames.docs.map((document) => document.ref.delete()));
  await userRef.delete();
  if (authUser) {
    await auth.deleteUser(uid).catch((error: unknown) => {
      const code = (error as { code?: unknown })?.code;
      if (code !== "auth/user-not-found") throw error;
    });
  }
}
