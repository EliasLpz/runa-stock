import type { User } from "firebase/auth";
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
import { buildDefaultUserProfile, userProfileSchema, type UserProfile } from "../model/schema";

function getUserDocRef(uid: string) {
  return doc(firestore, "users", uid);
}

/**
 * Lee `users/{uid}` sin rellenar huecos con valores permisivos. Si el documento no pasa el
 * esquema se devuelve `null` y no un perfil por defecto: en Runa Forge un fallback traía
 * `status: active` y una cuenta suspendida con un campo raro se veía activa (FIX-1257). Aquí un
 * perfil ilegible deja la UI en "cargando/sin acceso", y las reglas deciden de todos modos.
 */
export function parseUserProfile(
  uid: string,
  data: Record<string, unknown> | undefined,
): UserProfile | null {
  if (!data) return null;
  const parsed = userProfileSchema.safeParse({ ...data, uid });
  return parsed.success ? parsed.data : null;
}

export function subscribeUserProfile(
  uid: string,
  onChange: (profile: UserProfile | null) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    getUserDocRef(uid),
    (snapshot) => onChange(parseUserProfile(uid, snapshot.data())),
    onError,
  );
}

export async function getUserProfileOnce(uid: string): Promise<UserProfile | null> {
  const snapshot = await getDoc(getUserDocRef(uid));
  return parseUserProfile(uid, snapshot.data());
}

/** Todas las cuentas. Sólo el super admin puede listar `users` (`firestore.rules`). */
export function subscribeAllUserProfiles(
  onChange: (profiles: UserProfile[]) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    collection(firestore, "users"),
    (snapshot) =>
      onChange(
        snapshot.docs
          .map((document) => parseUserProfile(document.id, document.data()))
          .filter((profile): profile is UserProfile => profile !== null),
      ),
    onError,
  );
}

/**
 * Crea `users/{uid}` si no existe, con el username ya reservado. **No toca nada si ya existe**: el
 * cliente no puede reescribir roles ni estado (`firestore.rules`), y el username es inmutable.
 * Devuelve el perfil existente o el recién creado.
 */
export async function createUserProfileIfMissing(
  user: Pick<User, "uid" | "email" | "displayName">,
  username: string,
): Promise<UserProfile> {
  const ref = getUserDocRef(user.uid);
  const snapshot = await getDoc(ref);
  const existing = parseUserProfile(user.uid, snapshot.data());
  if (snapshot.exists() && existing) return existing;
  if (snapshot.exists()) {
    throw new Error(`users/${user.uid} existe pero no cumple el esquema`);
  }

  const profile = buildDefaultUserProfile({
    uid: user.uid,
    email: user.email,
    username,
    displayName: user.displayName,
  });
  await setDoc(ref, profile);
  return profile;
}

/** Username guardado en `users/{uid}`, o `null` si la cuenta todavía no tiene perfil. */
export async function getStoredUsername(uid: string): Promise<string | null> {
  const snapshot = await getDoc(getUserDocRef(uid));
  const username = snapshot.data()?.username;
  return typeof username === "string" && username.length > 0 ? username : null;
}

/** Constancia de aceptación de Términos y Aviso de Privacidad (`LEGAL_TERMS_VERSION`). */
export async function acceptLegalTerms(uid: string, version: string): Promise<void> {
  await updateDoc(getUserDocRef(uid), {
    legalAcceptedAt: Date.now(),
    legalAcceptedVersion: version,
  });
}
