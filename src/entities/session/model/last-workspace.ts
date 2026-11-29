/**
 * Recuerda, por cuenta, la última bodega visitada para volver a ella al iniciar sesión (Fase 2:
 * un empleado puede estar en varias). Es comodidad, no seguridad: si ya no tiene acceso, el
 * `WorkspaceGate` lo dice y las reglas lo impiden.
 */
function storageKey(uid: string): string {
  return `rs:lastWorkspace:${uid}`;
}

export function readLastWorkspaceSlug(uid: string): string | null {
  try {
    return window.localStorage.getItem(storageKey(uid));
  } catch {
    return null;
  }
}

export function writeLastWorkspaceSlug(uid: string, slug: string): void {
  try {
    window.localStorage.setItem(storageKey(uid), slug);
  } catch {
    // Navegación privada o almacenamiento bloqueado: se pierde la comodidad, nada más.
  }
}
