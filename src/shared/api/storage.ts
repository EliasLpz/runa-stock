import { deleteObject, getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { logger } from "@/shared/lib/logger";
import { storage } from "./firebase";

const ALLOWED_MIME_TYPES = ["image/png", "image/jpeg", "image/webp"];

/** Tope de una imagen (producto, foto de la caja de una compra, logo). `storage.rules` repite el
 * mismo tope cuando las rutas se abran: esta validación es para avisar antes, no la que manda. */
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

export class InvalidUploadError extends Error {}

/**
 * Valida formato y tamaño **antes** de subir (FIX-0917 de Runa Forge): quien elige un archivo
 * inválido se entera en el momento y no al final de llenar el formulario. `uploadWorkspaceImage`
 * la vuelve a llamar, así que el guardia real no se mueve.
 */
export function assertValidImageFile(file: File): void {
  if (!ALLOWED_MIME_TYPES.includes(file.type)) {
    throw new InvalidUploadError("Formato no permitido. Usa PNG, JPEG o WEBP.");
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new InvalidUploadError("El archivo no puede superar 2MB.");
  }
}

function extensionFromMimeType(mimeType: string): string {
  return mimeType.split("/")[1] ?? "png";
}

/**
 * Sube una imagen bajo `workspaces/{workspaceId}/{folder}/{uuid}.{ext}` (§11 del plan: `folder` es
 * `products/{productId}`, `purchaseOrders/{id}` o `branding`). El UUID evita sobrescrituras entre
 * subidas concurrentes. La compresión en cliente se hace antes de llamar aquí.
 */
export async function uploadWorkspaceImage(
  workspaceId: string,
  folder: string,
  file: File,
): Promise<string> {
  assertValidImageFile(file);
  const extension = extensionFromMimeType(file.type);
  const path = `workspaces/${workspaceId}/${folder}/${crypto.randomUUID()}.${extension}`;
  const storageRef = ref(storage, path);
  try {
    await uploadBytes(storageRef, file);
    return await getDownloadURL(storageRef);
  } catch (error) {
    logger.storageError("uploadWorkspaceImage", error, { path });
    throw error;
  }
}

/** Best-effort: si el archivo ya no existe en Storage, no bloquea la operación del caller. */
export async function deleteWorkspaceImage(url: string): Promise<void> {
  try {
    await deleteObject(ref(storage, url));
  } catch (error) {
    logger.storageError("deleteWorkspaceImage", error, { path: url });
  }
}
