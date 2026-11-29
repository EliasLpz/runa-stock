import type { Auth } from "firebase-admin/auth";
import type { Firestore } from "firebase-admin/firestore";
import type { LocationRole } from "@/entities/location";

/** Marca que deja la siembra en la bodega: sólo se borra y se vuelve a sembrar lo que la tiene. */
export const SEED_MARKER = "seedProfile";

export type SeedAccount = {
  uid: string;
  email: string;
  displayName: string;
};

export type SeedWorkspace = {
  id: string;
  name: string;
  owner: SeedAccount;
  branches: Array<{
    id: string;
    name: string;
    contactName: string | null;
    defaultPaymentMode: "credit" | "consignment" | "prepaid";
    defaultMarkupPct: number | null;
  }>;
  members: Array<SeedAccount & { access: Record<string, LocationRole> }>;
};

/**
 * Cuenta de Firebase Auth con uid fijo (el dueño de una bodega tiene `uid == wid`). Si ya existe
 * con ese uid se le reponen correo, nombre y contraseña; si el correo lo tiene otro uid, aborta en
 * vez de tocar una cuenta que no es de la siembra.
 */
export async function upsertAuthUser(auth: Auth, account: SeedAccount, password: string) {
  const fields = {
    email: account.email,
    emailVerified: true,
    displayName: account.displayName,
    password,
    disabled: false,
  };
  const byEmail = await auth.getUserByEmail(account.email).catch(() => null);
  if (byEmail && byEmail.uid !== account.uid) {
    throw new Error(
      `El correo ${account.email} ya es de otra cuenta (${byEmail.uid}); la siembra no la toca.`,
    );
  }
  const existing = await auth.getUser(account.uid).catch(() => null);
  if (existing) await auth.updateUser(account.uid, fields);
  else await auth.createUser({ uid: account.uid, ...fields });
}

/** Perfil `users/{uid}` + `usernames/{slug}` como los deja el alta de cuenta (Fase 1). */
async function writeProfile(
  db: Firestore,
  account: SeedAccount,
  memberships: Array<{ workspaceId: string; workspaceName: string; workspaceUsername: string }>,
  legalVersion: string,
  now: number,
) {
  await db.collection("usernames").doc(account.uid).set({
    username: account.uid,
    ownerId: account.uid,
    createdAt: now,
  });
  await db
    .collection("users")
    .doc(account.uid)
    .set({
      uid: account.uid,
      email: account.email,
      username: account.uid,
      displayName: account.displayName,
      roles: [],
      status: "active",
      legalAcceptedAt: now,
      legalAcceptedVersion: legalVersion,
      memberships: memberships.map((entry) => ({ ...entry, status: "active" })),
      createdAt: now,
      suspendedAt: null,
      suspendedReason: null,
    });
}

/**
 * Borra una bodega sembrada antes (con su tienda pública) para volver a empezar limpio. Si la
 * bodega existe y no la sembró este perfil, aborta: la siembra nunca borra datos reales.
 */
export async function resetSeedWorkspace(db: Firestore, workspaceId: string, profile: string) {
  const ref = db.collection("workspaces").doc(workspaceId);
  const snapshot = await ref.get();
  if (snapshot.exists && snapshot.data()?.[SEED_MARKER] !== profile) {
    throw new Error(
      `La bodega "${workspaceId}" existe y no es del perfil ${profile}: no se toca. Abortado.`,
    );
  }
  for (const collection of ["storefronts", "publicListings"]) {
    const docs = await db.collection(collection).where("workspaceId", "==", workspaceId).get();
    await Promise.all(docs.docs.map((document) => document.ref.delete()));
  }
  if (snapshot.exists) await db.recursiveDelete(ref);
}

/** Bodega activa con sus puntos, su gente y los perfiles de todos (Fases 1 y 2). */
export async function writeWorkspace(
  db: Firestore,
  auth: Auth,
  seed: SeedWorkspace,
  options: { profile: string; password: string; legalVersion: string },
) {
  const now = Date.now();
  for (const account of [seed.owner, ...seed.members]) {
    await upsertAuthUser(auth, account, options.password);
  }
  await writeProfile(db, seed.owner, [], options.legalVersion, now);

  const ref = db.collection("workspaces").doc(seed.id);
  await ref.set({
    workspaceId: seed.id,
    ownerId: seed.id,
    name: seed.name,
    username: seed.id,
    status: "active",
    settings: {},
    createdAt: now,
    approvedAt: now,
    approvedBy: "seed",
    suspendedAt: null,
    suspendedBy: null,
    suspendedReason: null,
    [SEED_MARKER]: options.profile,
  });

  for (const branch of seed.branches) {
    await ref.collection("branches").doc(branch.id).set({
      name: branch.name,
      contactName: branch.contactName,
      phone: null,
      status: "active",
      defaultPaymentMode: branch.defaultPaymentMode,
      defaultMarkupPct: branch.defaultMarkupPct,
      createdAt: now,
      archivedAt: null,
    });
  }

  for (const member of seed.members) {
    await writeProfile(
      db,
      member,
      [{ workspaceId: seed.id, workspaceName: seed.name, workspaceUsername: seed.id }],
      options.legalVersion,
      now,
    );
    await ref
      .collection("members")
      .doc(member.uid)
      .set({
        uid: member.uid,
        email: member.email,
        displayName: member.displayName,
        status: "active",
        access: member.access,
        locationIds: Object.keys(member.access),
        workspaceStatus: "active",
        suspendedLocations: [],
        invitedBy: seed.id,
        joinedAt: now,
      });
  }
}
