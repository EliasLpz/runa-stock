/**
 * Compresión de imágenes en el navegador (D-3.5), sin dependencias: se dibuja en un `<canvas>` a
 * máximo `maxDimension` px por lado y se exporta a WebP (o JPEG si el navegador no sabe WebP),
 * bajando la calidad hasta caber en `maxBytes`. `storage.rules` repite el tope: esto evita subir
 * una foto de 8 MB del teléfono, no es la seguridad.
 */
export type CompressOptions = {
  maxDimension?: number;
  maxBytes?: number;
  /** Calidad inicial (0-1). Se baja en pasos de 0.1 hasta `minQuality`. */
  quality?: number;
  minQuality?: number;
};

export const DEFAULT_MAX_DIMENSION = 1600;
export const DEFAULT_MAX_IMAGE_BYTES = 2 * 1024 * 1024;

export class ImageCompressError extends Error {}

/** Medidas que caben en `maxDimension` conservando la proporción. Nunca agranda. */
export function fitWithin(
  width: number,
  height: number,
  maxDimension: number,
): { width: number; height: number } {
  if (width <= 0 || height <= 0) return { width: 0, height: 0 };
  const scale = Math.min(1, maxDimension / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
}

export async function loadBitmap(file: Blob): Promise<{
  source: CanvasImageSource;
  width: number;
  height: number;
  release: () => void;
}> {
  if (typeof createImageBitmap === "function") {
    const bitmap = await createImageBitmap(file);
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      release: () => bitmap.close(),
    };
  }
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;
  await image.decode();
  return {
    source: image,
    width: image.naturalWidth,
    height: image.naturalHeight,
    release: () => URL.revokeObjectURL(url),
  };
}

export async function compressImage(file: File, options: CompressOptions = {}): Promise<File> {
  const maxDimension = options.maxDimension ?? DEFAULT_MAX_DIMENSION;
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_IMAGE_BYTES;
  const minQuality = options.minQuality ?? 0.4;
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
    const size = fitWithin(bitmap.width, bitmap.height, maxDimension);
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext("2d");
    if (!context) throw new ImageCompressError("Este navegador no puede procesar imágenes.");
    context.drawImage(bitmap.source, 0, 0, size.width, size.height);

    const baseName = file.name.replace(/\.[^.]+$/, "") || "imagen";
    for (const type of ["image/webp", "image/jpeg"]) {
      let quality = options.quality ?? 0.82;
      while (quality >= minQuality - 1e-9) {
        const blob = await canvasToBlob(canvas, type, quality);
        // Safari viejo ignora WebP y devuelve PNG: se descarta y se intenta JPEG.
        if (!blob || blob.type !== type) break;
        if (blob.size <= maxBytes) {
          const extension = type === "image/webp" ? "webp" : "jpg";
          return new File([blob], `${baseName}.${extension}`, { type });
        }
        quality -= 0.1;
      }
    }
    throw new ImageCompressError("La imagen sigue pesando más de 2 MB después de comprimirla.");
  } finally {
    bitmap.release();
  }
}
