import { transparentBackground, visibleLuminance } from "./app-icons";
import { fitWithin, ImageCompressError, loadBitmap } from "./image-compress";

/**
 * Versión "plana" del logo (1.2.4): PNG sin transparencia, para los correos y la vista previa al
 * compartir el enlace. El logo original se queda como está (la tienda y los PDF lo pintan bien con
 * su transparencia), pero fuera de la app no hay garantía: Outlook no sabe WebP, y varios clientes
 * de correo y lectores de vista previa tiran el canal alfa y lo transparente sale negro. Un logo de
 * trazos negros sobre transparente llegaba como un rectángulo negro.
 *
 * Lo transparente se rellena de blanco (la tarjeta del correo es blanca) o, si lo que se ve del
 * logo es claro, de casi negro con un margen alrededor, para que no desaparezca.
 */
export const FLAT_LOGO_MAX_DIMENSION = 800;
const FLAT_LOGO_MAX_BYTES = 2 * 1024 * 1024;
/** Margen, por lado, cuando el fondo es oscuro (se ve como una placa); sobre blanco no hace falta. */
const DARK_PADDING = 0.12;
const PROBE_SIZE = 64;

/** Si algún pixel (de la muestra) deja ver lo de atrás. */
export function hasTransparency(pixels: ArrayLike<number>): boolean {
  for (let i = 3; i < pixels.length; i += 4) {
    if ((pixels[i] ?? 255) < 250) return true;
  }
  return false;
}

/** Fondo del logo plano: ninguno si ya es opaco; si no, blanco u oscuro según lo que se ve. */
export function flatLogoBackground(pixels: ArrayLike<number>): string | null {
  if (!hasTransparency(pixels)) return null;
  return transparentBackground(visibleLuminance(pixels));
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
}

export async function generateFlatLogo(image: Blob): Promise<File> {
  if (!image.type.startsWith("image/")) {
    throw new ImageCompressError("El archivo no es una imagen.");
  }
  let bitmap;
  try {
    bitmap = await loadBitmap(image);
  } catch {
    throw new ImageCompressError("No se pudo leer el logo. Prueba con JPG, PNG o WEBP.");
  }
  try {
    const probe = document.createElement("canvas");
    probe.width = PROBE_SIZE;
    probe.height = PROBE_SIZE;
    const probeContext = probe.getContext("2d", { willReadFrequently: true });
    if (!probeContext) throw new ImageCompressError("El navegador no pudo procesar el logo.");
    probeContext.drawImage(bitmap.source, 0, 0, PROBE_SIZE, PROBE_SIZE);
    const background = flatLogoBackground(
      probeContext.getImageData(0, 0, PROBE_SIZE, PROBE_SIZE).data,
    );

    const size = fitWithin(bitmap.width, bitmap.height, FLAT_LOGO_MAX_DIMENSION);
    const dark = background !== null && background !== "#ffffff";
    const padding = dark ? Math.round(Math.max(size.width, size.height) * DARK_PADDING) : 0;
    const canvas = document.createElement("canvas");
    canvas.width = size.width + padding * 2;
    canvas.height = size.height + padding * 2;
    const context = canvas.getContext("2d");
    if (!context) throw new ImageCompressError("El navegador no pudo procesar el logo.");
    context.imageSmoothingQuality = "high";
    // Siempre se pinta un fondo: aun un logo "opaco" puede traer pixeles sueltos casi transparentes.
    context.fillStyle = background ?? "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap.source, padding, padding, size.width, size.height);

    // PNG para que los trazos no se embarren; una foto grande que no quepa, en JPEG (ya es opaca).
    const png = await canvasToBlob(canvas, "image/png");
    if (png && png.type === "image/png" && png.size <= FLAT_LOGO_MAX_BYTES) {
      return new File([png], "logo-plano.png", { type: "image/png" });
    }
    for (let quality = 0.9; quality >= 0.5; quality -= 0.1) {
      const jpeg = await canvasToBlob(canvas, "image/jpeg", quality);
      if (jpeg && jpeg.type === "image/jpeg" && jpeg.size <= FLAT_LOGO_MAX_BYTES) {
        return new File([jpeg], "logo-plano.jpg", { type: "image/jpeg" });
      }
    }
    throw new ImageCompressError("No se pudo preparar el logo para los correos.");
  } finally {
    bitmap.release();
  }
}
