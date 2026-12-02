/**
 * Cuándo volver a ofrecer la app. "Ahora no" la esconde dos semanas en este dispositivo (quien no
 * sabía que se instala merece otro aviso, pero no a diario); "Ya la tengo" o instalarla la esconden
 * para siempre. Safari no avisa cuando se instala, por eso existe "Ya la tengo".
 */
export const SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;

const STORAGE_KEY = "runa-stock:pwa-install";

export type InstallDismissal = { kind: "snoozed"; at: number } | { kind: "installed" } | null;

export function parseDismissal(raw: string | null): InstallDismissal {
  if (!raw) return null;
  if (raw === "installed") return { kind: "installed" };
  const at = Number(raw);
  return Number.isFinite(at) && at > 0 ? { kind: "snoozed", at } : null;
}

export function shouldOffer(dismissal: InstallDismissal, now: number): boolean {
  if (!dismissal) return true;
  if (dismissal.kind === "installed") return false;
  return now - dismissal.at >= SNOOZE_MS;
}

export function readDismissal(): InstallDismissal {
  try {
    return parseDismissal(localStorage.getItem(STORAGE_KEY));
  } catch {
    // Sin almacenamiento (modo privado): mejor no insistir en cada carga.
    return { kind: "installed" };
  }
}

export function saveDismissal(kind: "snoozed" | "installed", now = Date.now()) {
  try {
    localStorage.setItem(STORAGE_KEY, kind === "installed" ? "installed" : String(now));
  } catch {
    // Sin almacenamiento: el aviso vuelve en la próxima carga, nada más.
  }
}
