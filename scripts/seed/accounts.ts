import type { Auth } from "firebase-admin/auth";
import type { Firestore } from "firebase-admin/firestore";
import type { getAdminStorageBucket } from "@/shared/api/firebase-admin";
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

type Bucket = NonNullable<ReturnType<typeof getAdminStorageBucket>>;

/** Lo que dejó `removeSeedWorkspace`, para el resumen en consola. */
export type RemovalReport = {
  workspaceExisted: boolean;
  files: number;
  accounts: string[];
  detachedUsers: number;
};

/**
 * Borra por completo una bodega sembrada (Ajustes 9, `npm run seed:borrar`): sus datos en
 * Firestore (con tienda pública, enlaces, invitaciones y dominios), sus archivos en Storage
 * (`workspaces/{wid}/…`) y las cuentas sembradas en Auth con sus perfiles. Sirve para enseñar el
 * sistema, moverle cosas y dejar todo limpio al terminar.
 *
 * Las mismas guardas que la siembra: si la bodega existe y no la sembró este perfil, aborta sin
 * tocar nada. Sólo borra cuentas `@example.com` de la siembra; a alguien real que invitaste a la
 * bodega durante la demostración sólo le quita esa bodega de su lista, su cuenta se queda.
 */
export async function removeSeedWorkspace(
  db: Firestore,
  auth: Auth,
  bucket: Bucket | null,
  seed: Pick<SeedWorkspace, "id" | "owner" | "members">,
  profile: string,
): Promise<RemovalReport> {
  const workspaceId = seed.id;
  const ref = db.collection("workspaces").doc(workspaceId);
  const snapshot = await ref.get();
  if (snapshot.exists && snapshot.data()?.[SEED_MARKER] !== profile) {
    throw new Error(
      `La bodega "${workspaceId}" existe y no es del perfil ${profile}: no se toca. Abortado.`,
    );
  }
  const seedAccounts = [seed.owner, ...seed.members].filter((account) =>
    account.email.endsWith("@example.com"),
  );
  const seedUids = new Set(seedAccounts.map((account) => account.uid));

  // Gente que entró a la bodega (sembrada o invitada en la demostración), antes de borrarla.
  const memberUids = snapshot.exists
    ? (await ref.collection("members").get()).docs.map((document) => document.id)
    : [];

  // Lo que vive fuera de `workspaces/{wid}` y apunta a la bodega.
  for (const collection of ["storefronts", "publicListings", "invites", "domains"]) {
    const docs = await db.collection(collection).where("workspaceId", "==", workspaceId).get();
    await Promise.all(docs.docs.map((document) => document.ref.delete()));
  }
  // Su enlace y los que haya estrenado al cambiarlo en Marca.
  const usernames = await db.collection("usernames").where("ownerId", "==", workspaceId).get();
  await Promise.all(usernames.docs.map((document) => document.ref.delete()));

  let files = 0;
  if (bucket) {
    const [found] = await bucket.getFiles({ prefix: `workspaces/${workspaceId}/` });
    await Promise.all(found.map((file) => file.delete()));
    files = found.length;
  }

  if (snapshot.exists) await db.recursiveDelete(ref);

  const accounts: string[] = [];
  for (const account of seedAccounts) {
    await db.collection("users").doc(account.uid).delete();
    await db.collection("usernames").doc(account.uid).delete();
    const user = await auth.getUser(account.uid).catch(() => null);
    // Mismo uid pero otro correo = ya no es la cuenta sembrada: no se borra.
    if (user && user.email === account.email) {
      await auth.deleteUser(account.uid);
      accounts.push(account.email);
    }
  }

  let detachedUsers = 0;
  for (const uid of memberUids.filter((uid) => !seedUids.has(uid))) {
    const profileRef = db.collection("users").doc(uid);
    const data = (await profileRef.get()).data();
    const memberships = Array.isArray(data?.memberships) ? data.memberships : null;
    if (!memberships) continue;
    const kept = memberships.filter(
      (entry: { workspaceId?: unknown }) => entry?.workspaceId !== workspaceId,
    );
    if (kept.length !== memberships.length) {
      await profileRef.update({ memberships: kept });
      detachedUsers += 1;
    }
  }

  return { workspaceExisted: snapshot.exists, files, accounts, detachedUsers };
}
