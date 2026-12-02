/**
 * Apertura de la cámara para escanear (D-3). Vive aparte del componente para probar sin navegador
 * lo que decide: qué cámara trasera usar y qué decirle a quien no pudo abrirla.
 *
 * Por qué existe (Chrome en Android, 2-dic-2026): con varias cámaras traseras `facingMode:
 * "environment"` puede tomar la gran angular o el teleobjetivo, que no enfocan de cerca, y la
 * resolución por omisión (640×480) deja las barras finas ilegibles. Safari en iPhone toma la
 * principal y por eso allá sí leía.
 */

/** Resolución pedida: suficiente para barras finas sin ahogar a un teléfono modesto. */
const VIDEO_SIZE = { width: { ideal: 1280 }, height: { ideal: 720 } } as const;

export const BACK_CAMERA: MediaTrackConstraints = {
  facingMode: { ideal: "environment" },
  ...VIDEO_SIZE,
};

/** Error propio para el navegador sin `getUserMedia` (página sin HTTPS o navegador dentro de otra app). */
export class CameraUnsupportedError extends Error {
  constructor() {
    super("camera-unsupported");
    this.name = "CameraUnsupportedError";
  }
}

type DeviceLike = Pick<MediaDeviceInfo, "deviceId" | "kind" | "label">;

/**
 * En Android las cámaras se llaman "camera2 N, facing back" y la 0 es la principal (la que enfoca
 * de cerca). Devuelve su `deviceId` sólo si hay más de una trasera; si no, no hay nada que elegir.
 */
export function pickMainBackCamera(devices: DeviceLike[]): string | null {
  const back = devices
    .filter((device) => device.kind === "videoinput")
    .map((device) => ({ device, match: /camera2 (\d+),\s*facing back/i.exec(device.label) }))
    .filter(
      (entry): entry is { device: DeviceLike; match: RegExpExecArray } => entry.match !== null,
    )
    .sort((a, b) => Number(a.match[1]) - Number(b.match[1]));
  if (back.length < 2) return null;
  return back[0].device.deviceId || null;
}

/** Nombre del error, venga como `Error` o como `DOMException` (no siempre heredan de `Error`). */
function errorName(error: unknown): string {
  return typeof error === "object" && error !== null && "name" in error ? String(error.name) : "";
}

function stopStream(stream: MediaStream) {
  stream.getTracks().forEach((track) => track.stop());
}

/** Pide enfoque continuo donde se puede (Chrome en Android lo expone); si no, se queda como está. */
async function preferContinuousFocus(track: MediaStreamTrack | undefined) {
  const capabilities = track?.getCapabilities?.() as { focusMode?: string[] } | undefined;
  if (!track || !capabilities?.focusMode?.includes("continuous")) return;
  try {
    await track.applyConstraints({
      advanced: [{ focusMode: "continuous" } as MediaTrackConstraintSet],
    });
  } catch {
    // Enfocar es una mejora; sin ella la cámara sigue sirviendo.
  }
}

/** Si el navegador tomó otra trasera que no es la principal, se cambia a la principal. */
async function switchToMainBackCamera(stream: MediaStream): Promise<MediaStream> {
  const track = stream.getVideoTracks()[0];
  if (!track || !navigator.mediaDevices.enumerateDevices) return stream;
  let mainId: string | null = null;
  try {
    mainId = pickMainBackCamera(await navigator.mediaDevices.enumerateDevices());
  } catch {
    return stream;
  }
  if (!mainId || track.getSettings().deviceId === mainId) return stream;
  try {
    const main = await navigator.mediaDevices.getUserMedia({
      video: { deviceId: { exact: mainId }, ...VIDEO_SIZE },
      audio: false,
    });
    stopStream(stream);
    return main;
  } catch {
    return stream;
  }
}

/**
 * Abre la cámara trasera lista para escanear. Si el navegador no acepta la resolución pedida, abre
 * la que tenga (`video: true`). El llamador detiene el stream al cerrar.
 */
export async function openBackCamera(): Promise<MediaStream> {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    throw new CameraUnsupportedError();
  }
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: BACK_CAMERA, audio: false });
  } catch (error) {
    const name = errorName(error);
    if (name !== "OverconstrainedError" && name !== "TypeError" && name !== "NotFoundError") {
      throw error;
    }
    stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
  }
  stream = await switchToMainBackCamera(stream);
  await preferContinuousFocus(stream.getVideoTracks()[0]);
  return stream;
}

/** Lo que se le dice a quien no pudo abrir la cámara. Siempre regresa a la pistola. */
export function cameraErrorMessage(error: unknown): string {
  switch (errorName(error)) {
    case "NotAllowedError":
    case "SecurityError":
      return "El navegador no tiene permiso de usar la cámara. Dale permiso en el candado junto a la dirección (y en los ajustes del teléfono para el navegador) y vuelve a intentar.";
    case "NotReadableError":
    case "AbortError":
      return "La cámara está ocupada por otra app. Ciérrala y vuelve a intentar.";
    case "NotFoundError":
    case "OverconstrainedError":
      return "No encontramos una cámara en este equipo. Seguimos con la pistola.";
    case "CameraUnsupportedError":
      return "Este navegador no deja usar la cámara. Abre la página directo en Chrome o Safari (no dentro de WhatsApp u otra app).";
    default:
      return "No se pudo abrir la cámara en este navegador. Prueba con Safari o con Chrome actualizado; mientras, seguimos con la pistola.";
  }
}
