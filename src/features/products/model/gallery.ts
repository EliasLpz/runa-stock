import type { GalleryItem } from "@/shared/lib/gallery";

export { urlsToGallery } from "@/shared/lib/gallery";
export type { GalleryItem };

/** Diferencia de códigos: qué asignar y qué liberar al guardar. */
export function diffBarcodes(
  before: string[],
  after: string[],
): { toAssign: string[]; toRelease: string[] } {
  return {
    toAssign: after.filter((code) => !before.includes(code)),
    toRelease: before.filter((code) => !after.includes(code)),
  };
}
