/**
 * Ruta del objeto dentro del bucket a partir de su URL de descarga (`/v0/b/{bucket}/o/{ruta}`), o
 * `null` si no lo parece. Para leerlo con el Admin SDK desde una ruta `/api`.
 */
export function storageObjectPath(url: string): string | null {
  try {
    const pathname = new URL(url).pathname;
    const marker = "/o/";
    const index = pathname.indexOf(marker);
    return index === -1 ? null : decodeURIComponent(pathname.slice(index + marker.length));
  } catch {
    return null;
  }
}
