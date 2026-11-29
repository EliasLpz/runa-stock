import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from "firebase/auth";
import { auth } from "@/shared/api/firebase";

const googleProvider = new GoogleAuthProvider();

/** Google sólo por popup (D-1.5): el redirect pierde el estado en Safari/iOS y con dominios
 * propios (Fase 14) exige configuración extra por dominio. */
export async function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function signInWithEmail(email: string, password: string) {
  return signInWithEmailAndPassword(auth, email, password);
}

/** Alta con correo. Manda el correo nativo de verificación de Firebase Auth (sin Resend): el
 * super admin por `INITIAL_ADMIN_EMAIL` exige correo verificado. */
export async function signUpWithEmail(email: string, password: string) {
  const credential = await createUserWithEmailAndPassword(auth, email, password);
  await sendEmailVerification(credential.user).catch(() => undefined);
  return credential;
}

export async function resetPassword(email: string) {
  return sendPasswordResetEmail(auth, email);
}

export async function signOutUser() {
  await signOut(auth);
}
