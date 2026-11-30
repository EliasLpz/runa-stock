/** Cómo escanea este dispositivo (D-3): pistola por defecto o cámara. Se recuerda por equipo. */
export type ScannerMode = "gun" | "camera";

const KEY = "rs:scannerMode";

export function readScannerMode(): ScannerMode {
  try {
    return window.localStorage.getItem(KEY) === "camera" ? "camera" : "gun";
  } catch {
    return "gun";
  }
}

export function writeScannerMode(mode: ScannerMode): void {
  try {
    window.localStorage.setItem(KEY, mode);
  } catch {
    // Sin almacenamiento sólo se pierde la preferencia.
  }
}

/** Ignora el mismo código leído dos veces seguidas por la cámara en menos de `windowMs`. */
export function createDedupe(windowMs = 1500) {
  let last: { code: string; at: number } | null = null;
  return (code: string, now: number = Date.now()): boolean => {
    if (last && last.code === code && now - last.at < windowMs) return false;
    last = { code, at: now };
    return true;
  };
}
