/** Foto en el formulario: ya subida (`url`) o recién elegida y comprimida (`file`). */
export type GalleryItem =
  | { kind: "url"; key: string; url: string }
  | { kind: "file"; key: string; file: File; preview: string };

export function urlsToGallery(urls: string[]): GalleryItem[] {
  return urls.map((url) => ({ kind: "url", key: url, url }));
}
