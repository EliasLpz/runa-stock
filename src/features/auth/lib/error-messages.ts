import { FirebaseError } from "firebase/app";

const MESSAGES: Record<string, string> = {
  "auth/invalid-credential": "Correo o contraseña incorrectos.",
  "auth/invalid-email": "El correo ingresado no es válido.",
  "auth/user-not-found": "No existe una cuenta con ese correo.",
  "auth/wrong-password": "Correo o contraseña incorrectos.",
  "auth/email-already-in-use": "Ya existe una cuenta con ese correo.",
  "auth/weak-password": "La contraseña es demasiado débil.",
  "auth/too-many-requests": "Demasiados intentos. Intenta de nuevo más tarde.",
  "auth/popup-closed-by-user": "Se cerró la ventana de Google antes de completar el acceso.",
};

/**
 * Traduce el error a la frase que ve el usuario. **No registra nada**: cada `catch` que la usa ya
 * llama a `logger.authError` con su propio contexto (FIX-2001). Cuando esta función además
 * registraba, un login fallido salía dos veces en la consola y la segunda mentía — el contexto
 * estaba fijo en `"signIn"` aunque el fallo viniera de registrarse o de recuperar la contraseña.
 */
/**
 * El SDK de Firebase lanza esto —un `Error` pelado, **sin `code`**— cuando su persistencia de
 * IndexedDB se encuentra la pestaña oculta (FIX-0551). Pasaba al volver de la ventana de Google en
 * el Safari del iPad, y caía en «Ocurrió un error inesperado»: la peor frase posible ahí, porque el
 * usuario acababa de autenticarse bien y no tenía forma de saber que el problema no era su cuenta.
 *
 * La causa está corregida en `firebase/config` moviendo localStorage al frente de la jerarquía.
 * Esto **no es código muerto**: IndexedDB sigue de respaldo para el navegador donde localStorage no
 * esté disponible, y ése es justo el camino donde puede volver a aparecer.
 */
function isStorageBlockedError(error: unknown): boolean {
  return error instanceof Error && /database is closing\/hidden/i.test(error.message);
}

export function getAuthErrorMessage(error: unknown): string {
  if (error instanceof FirebaseError) {
    return MESSAGES[error.code] ?? "Ocurrió un error al autenticar. Intenta de nuevo.";
  }
  if (isStorageBlockedError(error)) {
    return "Tu navegador bloqueó el guardado de la sesión. Vuelve a intentar sin usar navegación privada, o entra desde otro navegador.";
  }
  return "Ocurrió un error inesperado. Intenta de nuevo.";
}
