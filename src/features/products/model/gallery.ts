/** Foto en el formulario: ya subida (`url`) o recién elegida y comprimida (`file`). */
export type GalleryItem =
  | { kind: "url"; key: string; url: string }
  | { kind: "file"; key: string; file: File; preview: string };

export function urlsToGallery(urls: string[]): GalleryItem[] {
  return urls.map((url) => ({ kind: "url", key: url, url }));
}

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
