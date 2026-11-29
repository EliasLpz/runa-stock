/**
 * `true` si el error es un `permission-denied` de Firestore (FIX-2512).
 *
 * ## Por qué merece un trato distinto del resto de errores de lectura
 *
 * Un `permission-denied` **no es una condición del usuario, es un defecto nuestro**: significa que
 * una pantalla pidió una colección que `firestore.rules` le cierra a ese rol. Quien lo recibe no
 * puede hacer absolutamente nada al respecto —no puede concederse permiso— y lo que ve es un aviso
 * rojo en inglés, «Missing or insufficient permissions», repetido en cada carga de página. Eso es
 * castigar al usuario por un error de programación.
 *
 * Así que estos errores **se registran y no se anuncian**: siguen llegando al `logger` con su ruta,
 * que es donde sirven, y dejan de ensuciar la pantalla de quien no puede resolverlos. El arreglo
 * de verdad es siempre el mismo y va en la pantalla: no pedir lo que ese rol no puede tener (ver
 * el parámetro `enabled` de `useWorkspaceSubcollectionQuery`).
 *
 * Se comprueba por `code` y, como red, por el texto: el SDK de Firestore expone `code` en sus
 * `FirebaseError`, pero un error que ya pasó por una capa intermedia puede llegar como `Error`
 * pelado con el mensaje original dentro.
 */
export function isPermissionDeniedError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const code = (error as { code?: unknown }).code;
  if (code === "permission-denied" || code === "storage/unauthorized") return true;
  const message = (error as { message?: unknown }).message;
  return typeof message === "string" && message.includes("Missing or insufficient permissions");
}
