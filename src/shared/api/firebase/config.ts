import { type FirebaseApp, getApps, initializeApp } from "firebase/app";
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "firebase/app-check";
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  browserSessionPersistence,
  connectAuthEmulator,
  getAuth,
  indexedDBLocalPersistence,
  initializeAuth,
  type Auth,
} from "firebase/auth";
import {
  connectFirestoreEmulator,
  type Firestore,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from "firebase/firestore";
import { connectStorageEmulator, type FirebaseStorage, getStorage } from "firebase/storage";
import { logger } from "@/shared/lib/logger";

declare global {
  interface Window {
    FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean | string;
  }
}

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
};

function getFirebaseApp(): FirebaseApp {
  return getApps()[0] ?? initializeApp(firebaseConfig);
}

export const firebaseApp = getFirebaseApp();

/**
 * Auth con **localStorage por delante de IndexedDB** (FIX-0551).
 *
 * `getAuth()` inicializa con la jerarquía `[indexedDB, localStorage, session]` y el SDK se queda
 * con la primera disponible, así que IndexedDB gana siempre. Con ella viene un guardia de
 * visibilidad que rompe el login con Google en el Safari del iPad:
 *
 * ```js
 * this.onPageHide = () => { this.isHiding = true; };          // pagehide / visibilitychange
 * async _openDb() { if (this.isHiding) throw new Error('Database is closing/hidden'); }
 * ```
 *
 * El guardia existe por un motivo real —WebKit cierra las conexiones de IndexedDB al mandar la
 * pestaña al fondo—, pero `signInWithPopup` hace exactamente eso: abre la ventana de Google, la
 * pestaña se oculta, y al volver el SDK escribe la sesión con la bandera todavía levantada. El
 * usuario se autentica bien y el login se cae **después**.
 *
 * `browserLocalPersistence` no tiene ese guardia y guarda lo mismo: unos kilobytes con el usuario
 * serializado, sincronizados entre pestañas por el evento `storage`.
 *
 * **Nadie pierde su sesión al desplegar esto.** El SDK busca al usuario guardado en TODAS las
 * persistencias de la lista y lo migra a la elegida; IndexedDB se queda de red por si localStorage
 * no estuviera disponible.
 *
 * `getAuth` en el servidor, donde no hay ni una ni otra y `initializeAuth` con persistencias de
 * navegador no tiene sentido. El `catch` cubre el «ya inicializado» del Fast Refresh.
 */
function getAuthInstance(): Auth {
  if (typeof window === "undefined") return getAuth(firebaseApp);
  try {
    return initializeAuth(firebaseApp, {
      popupRedirectResolver: browserPopupRedirectResolver,
      persistence: [browserLocalPersistence, indexedDBLocalPersistence, browserSessionPersistence],
    });
  } catch (error) {
    logger.ignored("firebase/config.getAuthInstance", error, "Auth ya inicializado");
    return getAuth(firebaseApp);
  }
}

export const auth: Auth = getAuthInstance();

// Cache offline de Firestore (multi-pestaña) según ARCHITECTURE.md.
// IndexedDB solo existe en el navegador: en SSR usamos el cache en memoria por defecto.
// El try/catch evita el error "already initialized" durante Fast Refresh en desarrollo.
function getFirestoreInstance(): Firestore {
  if (typeof window === "undefined") {
    return getFirestore(firebaseApp);
  }

  try {
    return initializeFirestore(firebaseApp, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    });
  } catch (error) {
    logger.ignored(
      "firebase/config.getFirestoreInstance",
      error,
      "sin caché persistente (otra pestaña la tomó o el navegador no la soporta)",
    );
    return getFirestore(firebaseApp);
  }
}

export const firestore: Firestore = getFirestoreInstance();

export const storage: FirebaseStorage = getStorage(firebaseApp);

/**
 * Emuladores locales (Fase 16): `NEXT_PUBLIC_USE_FIREBASE_EMULATORS=true` sólo para los e2e o el
 * desarrollo sin tocar el proyecto real (`npm run test:e2e:emulators`). Únicamente en localhost,
 * así que un build de producción con la variable puesta por error no se conecta a nada. El
 * servidor (Admin SDK) usa los suyos con `FIRESTORE_EMULATOR_HOST` y
 * `FIREBASE_AUTH_EMULATOR_HOST`.
 */
function connectEmulatorsIfEnabled(): void {
  if (typeof window === "undefined") return;
  if (process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS !== "true") return;
  if (!isLocalHost(window.location.hostname)) return;
  try {
    connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
    connectFirestoreEmulator(firestore, "127.0.0.1", 8080);
    connectStorageEmulator(storage, "127.0.0.1", 9199);
  } catch (error) {
    logger.ignored("firebase/config.connectEmulators", error, "emuladores ya conectados");
  }
}

/** `localhost` y `127.0.0.1` son el mismo entorno de desarrollo, y Playwright puede entrar por
 * cualquiera de los dos según `NEXT_PUBLIC_APP_URL`. */
function isLocalHost(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1";
}

/**
 * App Check anti-abuso (Fase 8): controlado por `NEXT_PUBLIC_ENABLE_APP_CHECK` para no exigir un
 * site key de reCAPTCHA en cada entorno de desarrollo; en producción exige además
 * `NEXT_PUBLIC_RECAPTCHA_SITE_KEY`. Ambas variables tienen que llegar en tiempo de BUILD: Next.js
 * inlinea los `NEXT_PUBLIC_*` en el bundle del navegador, así que declararlas sólo en runtime deja
 * este bloque apagado sin ningún aviso.
 *
 * Alcance real (Fase 60.19, y conviene que quede escrito para que nadie lo dude después):
 *
 * - App Check protege el acceso de **cliente** a Firestore y Cloud Storage. Las rutas de servidor
 *   (`/api/**`) usan el Admin SDK con credenciales de servicio y **no pasan por App Check** —
 *   aplicar el enforce no puede romperlas, ni las protege.
 * - **Un Server Component que lea con el SDK de cliente es un visitante sin token** (FIX-2018).
 *   Esta función sale en cuanto no hay `window`, así que en Node el SDK de cliente manda las
 *   lecturas sin App Check; en monitor se cuentan como «no verificadas» y en enforce Firestore
 *   las rechaza con `permission-denied` aunque la regla sea `allow read: if true`. Así cayeron la
 *   tienda, la cotización pública y el seguimiento el día del enforce. Toda lectura de Firestore
 *   desde un layout, un `generateMetadata` o el sitemap va por el Admin SDK
 *   (`@/entities/<slice>/server`), nunca por `@/shared/api/firebase`.
 * - La superficie que más fácil se rompe es el flujo **anónimo** de la tienda pública (Fase 12):
 *   un cliente final sin sesión lee el catálogo y levanta un ticket. Ese flujo corre en el mismo
 *   bundle y por tanto por esta misma inicialización; si la página de tienda se sirviera sin ella,
 *   el enforce la cortaría entera.
 * - Por eso el orden de despliegue no es negociable: **monitor primero**, leer la métrica de
 *   peticiones verificadas contra no verificadas, y sólo después enforce. Ver
 *   `docs/RUNBOOK-PRODUCCION.md` § App Check.
 */
function initializeAppCheckIfEnabled(): void {
  if (typeof window === "undefined") return;
  if (process.env.NEXT_PUBLIC_ENABLE_APP_CHECK !== "true") return;

  const siteKey = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY;
  if (!siteKey) {
    // Heredado de Runa Forge (Fase 60.19): esto era un `return` mudo, y ese silencio es el
    // problema. El aviso de privacidad afirma que los formularios públicos están protegidos con
    // App Check y reCAPTCHA Enterprise. Si la bandera está encendida y el site key no llegó al build —el
    // olvido natural, porque los `NEXT_PUBLIC_*` se inlinean en tiempo de compilación— la
    // protección queda apagada y el documento legal pasa a decir algo falso sin que nadie se
    // entere. Un error en el logger es exactamente la clase de alerta que sí exige una acción.
    logger.captureException(
      "initializeAppCheck",
      new Error("NEXT_PUBLIC_ENABLE_APP_CHECK=true sin NEXT_PUBLIC_RECAPTCHA_SITE_KEY"),
    );
    return;
  }

  if (isLocalHost(window.location.hostname)) {
    // Token de depuración, nunca en producción (Fase 60.19). Con `true`, Firebase genera un token
    // NUEVO en cada sesión de navegador y lo imprime en la consola: hay que registrarlo a mano
    // cada vez, y un Playwright que abre un perfil limpio en cada corrida se quedaría fuera en
    // cuanto se aplique el enforce. `NEXT_PUBLIC_APPCHECK_DEBUG_TOKEN` fija uno solo, registrado
    // una vez en Firebase → App Check → Apps → Tokens de depuración, y deja de ser manual.
    window.FIREBASE_APPCHECK_DEBUG_TOKEN = process.env.NEXT_PUBLIC_APPCHECK_DEBUG_TOKEN || true;
  }

  try {
    // reCAPTCHA Enterprise (1.0.4): App Check ya no deja registrar apps nuevas con reCAPTCHA v3,
    // sólo con Enterprise. La clave sale de Google Cloud -> Fraud Defense (reCAPTCHA) (tipo Sitio web,
    // sin casilla). Una clave v3 de google.com/recaptcha/admin con este proveedor, o al revés,
    // hace que el intercambio responda 400 "App not registered".
    initializeAppCheck(firebaseApp, {
      provider: new ReCaptchaEnterpriseProvider(siteKey),
      isTokenAutoRefreshEnabled: true,
    });
  } catch (error) {
    // Ya inicializado (Fast Refresh en desarrollo): no es un error real.
    logger.ignored("firebase/config.initializeAppCheck", error, "App Check ya inicializado");
  }
}

connectEmulatorsIfEnabled();
initializeAppCheckIfEnabled();
