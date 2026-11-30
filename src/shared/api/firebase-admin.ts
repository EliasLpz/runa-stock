import "server-only";
import { applicationDefault, cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { type Auth, getAuth } from "firebase-admin/auth";
import { type Firestore, getFirestore } from "firebase-admin/firestore";
import { getMessaging, type Messaging } from "firebase-admin/messaging";
import { getStorage, type Storage } from "firebase-admin/storage";

/**
 * Firebase Admin SDK: bypassa `firestore.rules` para escrituras de sistema (las rutas
 * transaccionales `/api/inventory/*`, §4.9 del plan) y para verificar un ID token fuera del SDK de
 * cliente (`verifyRequestUser`).
 *
 * Dos vías de credenciales, en este orden (Fase 60.12 — antes sólo existía la primera):
 * 1. `FIREBASE_CLIENT_EMAIL`/`FIREBASE_PRIVATE_KEY` explícitas (`.env.local` en desarrollo): la
 *    máquina de un desarrollador no tiene una identidad de servicio ambiental, así que necesita
 *    una llave de cuenta de servicio real.
 * 2. Si faltan, cae a Application Default Credentials — en producción (Firebase App Hosting,
 *    sobre Cloud Run) la identidad del propio backend (`firebase-app-hosting-compute@...`, con
 *    el rol `roles/firebase.sdkAdminServiceAgent`) ya autoriza al Admin SDK sin necesitar una
 *    llave privada en texto plano en ningún lado. Devuelve `null` sólo si ni siquiera hay
 *    `projectId`: la ruta que lo use responde 503 en vez de reventar al importar.
 */
function getAdminApp(): App | null {
  const existing = getApps()[0];
  if (existing) return existing;

  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (!projectId) return null;

  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (clientEmail && privateKey) {
    return initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) });
  }

  return initializeApp({ credential: applicationDefault(), projectId });
}

export function getAdminFirestore(): Firestore | null {
  const app = getAdminApp();
  return app ? getFirestore(app) : null;
}

/** Firebase Cloud Messaging del lado servidor: manda las notificaciones push (Ajustes 3). */
export function getAdminMessaging(): Messaging | null {
  const app = getAdminApp();
  return app ? getMessaging(app) : null;
}

export function getAdminAuth(): Auth | null {
  const app = getAdminApp();
  return app ? getAuth(app) : null;
}

/**
 * Bucket de Cloud Storage del lado servidor. Mismo nombre que usa el SDK de cliente
 * (`NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`), así que ambos lados ven los mismos objetos.
 *
 * **Requisito de despliegue:** firmar URLs V4 con Application Default Credentials (producción,
 * sin llave privada en texto plano) pasa por la API `iam.serviceAccounts.signBlob`. La identidad
 * del backend (`firebase-app-hosting-compute@...`) necesita `roles/iam.serviceAccountTokenCreator`
 * SOBRE SÍ MISMA, o `getSignedUrl` falla en runtime aunque todo lo demás funcione. En desarrollo
 * no aplica: `FIREBASE_CLIENT_EMAIL`/`FIREBASE_PRIVATE_KEY` firman localmente.
 */
/** El tipo real vive en `@google-cloud/storage`, dependencia transitiva de `firebase-admin`:
 * se deriva del propio SDK en vez de importarla directo para no acoplarse a un paquete que no
 * está en `package.json`. */
type AdminBucket = ReturnType<Storage["bucket"]>;

export function getAdminStorageBucket(): AdminBucket | null {
  const app = getAdminApp();
  const bucketName = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
  if (!app || !bucketName) return null;
  return getStorage(app).bucket(bucketName);
}

export function getStorageBucketName(): string | null {
  return process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ?? null;
}
