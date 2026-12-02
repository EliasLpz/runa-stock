/**
 * Cómo se puede instalar la app en este navegador:
 * - `prompt`: Chrome, Edge y Samsung Internet disparan `beforeinstallprompt` y la app abre el
 *   diálogo nativo con un botón.
 * - `ios`: Safari (y Chrome/Edge desde iOS 16.4) no tienen ese evento ni diálogo; sólo se instala
 *   a mano con Compartir → Agregar a inicio, así que se explican los pasos.
 * - `none`: ya instalada, navegador dentro de otra app (Instagram, Facebook…) o sin forma conocida.
 */
export type InstallPlatform = "prompt" | "ios" | "none";

export interface PlatformInput {
  userAgent: string;
  /** `navigator.maxTouchPoints`: un iPad con iPadOS 13+ se presenta como Mac de escritorio. */
  maxTouchPoints: number;
  standalone: boolean;
  hasPromptEvent: boolean;
}

/** Navegadores dentro de otra app: no tienen "Agregar a inicio" y las instrucciones confundirían. */
const IN_APP_BROWSER = /FBAN|FBAV|FB_IAB|Instagram|Line\/|TikTok|musical_ly|Snapchat|Twitter/i;

export function isIosDevice(userAgent: string, maxTouchPoints: number): boolean {
  if (/iPhone|iPad|iPod/i.test(userAgent)) return true;
  return /Macintosh/i.test(userAgent) && maxTouchPoints > 1;
}

export function installPlatform(input: PlatformInput): InstallPlatform {
  if (input.standalone) return "none";
  if (input.hasPromptEvent) return "prompt";
  if (!isIosDevice(input.userAgent, input.maxTouchPoints)) return "none";
  if (IN_APP_BROWSER.test(input.userAgent)) return "none";
  return "ios";
}

/** ¿Ya corre como app instalada? (Android/escritorio por `display-mode`, iOS por `standalone`). */
export function isRunningStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const iosStandalone = (window.navigator as Navigator & { standalone?: boolean }).standalone;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    iosStandalone === true
  );
}
