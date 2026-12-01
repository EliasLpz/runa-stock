import { ImageCompressError, loadBitmap } from "./image-compress";

/**
 * Íconos de la app instalable de una bodega (1.2.0), generados en el navegador con `<canvas>` a
 * partir de una sola imagen, sin dependencias. Salen en PNG porque el favicon y el ícono de Apple
 * no aceptan WebP.
 *
 * - `any` (192, 512, favicon 48): la imagen entera, centrada, con su transparencia.
 * - `apple` (180): iOS pinta de negro lo transparente, así que va sobre el color de fondo.
 * - `maskable` (512): Android lo recorta en círculo o en gota; la imagen va más chica sobre el
 *   color de fondo para que no se coma las orillas (zona segura del 80 %).
 *
 * El color de fondo sale de la esquina de la imagen si es opaca (así el relleno continúa su propio
 * fondo); si es transparente, blanco, o casi negro si lo que se ve de la imagen es claro (un logo
 * blanco sobre blanco desaparecería).
 */
export const APP_ICON_SPECS = [
  { key: "icon192", size: 192, kind: "any" },
  { key: "icon512", size: 512, kind: "any" },
  { key: "maskable512", size: 512, kind: "maskable" },
  { key: "apple180", size: 180, kind: "apple" },
  { key: "favicon48", size: 48, kind: "any" },
] as const;

export type AppIconFileKey = (typeof APP_ICON_SPECS)[number]["key"];
type IconKind = (typeof APP_ICON_SPECS)[number]["kind"];

/** Por debajo de esto el ícono de 512 se ve borroso: se avisa y se deja seguir. */
export const APP_ICON_MIN_SIDE = 512;

const LIGHT_BACKGROUND = "#ffffff";
const DARK_BACKGROUND = "#09090b";

/** Luminancia media (0-1) de los pixeles visibles de una imagen RGBA, o `null` si no hay. */
export function visibleLuminance(pixels: ArrayLike<number>): number | null {
  let total = 0;
  let count = 0;
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if ((pixels[i + 3] ?? 0) < 128) continue;
    total +=
      (0.2126 * (pixels[i] ?? 0) + 0.7152 * (pixels[i + 1] ?? 0) + 0.0722 * (pixels[i + 2] ?? 0)) /
      255;
    count += 1;
  }
  return count === 0 ? null : total / count;
}

/** Fondo para una imagen transparente: blanco, salvo que lo que se ve sea claro. */
export function transparentBackground(luminance: number | null): string {
  return luminance !== null && luminance > 0.6 ? DARK_BACKGROUND : LIGHT_BACKGROUND;
}

/** Qué fracción del lado ocupa la imagen, según el tipo de ícono y si trae fondo propio. */
export function iconScale(kind: IconKind, opaque: boolean): number {
  if (kind === "maskable") return opaque ? 0.8 : 0.62;
  if (kind === "apple") return opaque ? 1 : 0.8;
  return 1;
}

/** Rectángulo donde se dibuja la imagen dentro de un lienzo cuadrado de `size`, sin deformarla. */
export function containRect(
  width: number,
  height: number,
  size: number,
  scale: number,
): { x: number; y: number; width: number; height: number } {
  const box = size * scale;
  const ratio = Math.min(box / width, box / height);
  const w = width * ratio;
  const h = height * ratio;
  return { x: (size - w) / 2, y: (size - h) / 2, width: w, height: h };
}

function toHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((value) => value.toString(16).padStart(2, "0")).join("")}`;
}

function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new ImageCompressError("No se pudo generar"))),
      "image/png",
    ),
  );
}

export type GeneratedAppIcons = {
  files: Record<AppIconFileKey, File>;
  background: string;
  /** Lado más corto de la imagen original, para avisar si queda chica. */
  sourceSide: number;
};

export async function generateAppIcons(file: File): Promise<GeneratedAppIcons> {
  if (!file.type.startsWith("image/")) {
    throw new ImageCompressError("El archivo no es una imagen.");
  }
  let bitmap;
  try {
    bitmap = await loadBitmap(file);
  } catch {
    throw new ImageCompressError("No se pudo leer la imagen. Prueba con JPG, PNG o WEBP.");
  }
  try {
    // La esquina superior izquierda decide el fondo: opaca, se continúa; transparente, según lo
    // claro u oscuro de la imagen (muestra de 32 × 32).
    const probe = document.createElement("canvas");
    probe.width = 32;
    probe.height = 32;
    const probeContext = probe.getContext("2d", { willReadFrequently: true });
    if (!probeContext) throw new ImageCompressError("El navegador no pudo procesar la imagen.");
    probeContext.drawImage(bitmap.source, 0, 0, 1, 1, 0, 0, 4, 4);
    const [r = 255, g = 255, b = 255, a = 0] = probeContext.getImageData(1, 1, 1, 1).data;
    const opaque = a >= 250;
    let background = toHex(r, g, b);
    if (!opaque) {
      probeContext.clearRect(0, 0, 32, 32);
      probeContext.drawImage(bitmap.source, 0, 0, 32, 32);
      background = transparentBackground(
        visibleLuminance(probeContext.getImageData(0, 0, 32, 32).data),
      );
    }

    const entries = await Promise.all(
      APP_ICON_SPECS.map(async (spec) => {
        const canvas = document.createElement("canvas");
        canvas.width = spec.size;
        canvas.height = spec.size;
        const context = canvas.getContext("2d");
        if (!context) throw new ImageCompressError("El navegador no pudo procesar la imagen.");
        context.imageSmoothingQuality = "high";
        if (spec.kind !== "any") {
          context.fillStyle = background;
          context.fillRect(0, 0, spec.size, spec.size);
        }
        const rect = containRect(
          bitmap.width,
          bitmap.height,
          spec.size,
          iconScale(spec.kind, opaque),
        );
        context.drawImage(bitmap.source, rect.x, rect.y, rect.width, rect.height);
        const blob = await canvasToPng(canvas);
        return [spec.key, new File([blob], `${spec.key}.png`, { type: "image/png" })] as const;
      }),
    );
    return {
      files: Object.fromEntries(entries) as Record<AppIconFileKey, File>,
      background,
      sourceSide: Math.min(bitmap.width, bitmap.height),
    };
  } finally {
    bitmap.release();
  }
}
