/**
 * Fase 60.13: fuente de verdad única para resolver y aplicar el esquema de color (claro/oscuro).
 * El panel, la tienda pública y el script anti-FOUC de `layout.tsx` llaman exactamente a estas
 * dos funciones — evita que cada superficie reimplemente su propia lógica de `matchMedia` y
 * diverja. Vive en `shared` (sin dependencias) porque tanto `entities/system-settings` como
 * `entities/storefront` la necesitan, y `shared` no puede depender de ninguna entidad.
 */
export type ColorSchemePreference = "light" | "dark" | "system";
export type ResolvedColorScheme = "light" | "dark";

const PREFERS_DARK_QUERY = "(prefers-color-scheme: dark)";

/** `"system"` no es un valor almacenable resuelto: se resuelve contra la preferencia del
 * dispositivo que está pintando (el de la bodega en el panel, el del cliente final en la tienda
 * — nunca al revés, ver H-04/H-05 en el audit de la fase). Fuera del navegador (SSR) cae a
 * `"dark"`, el default del proyecto. */
export function resolveColorScheme(preference: ColorSchemePreference): ResolvedColorScheme {
  if (preference !== "system") return preference;
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return "dark";
  return window.matchMedia(PREFERS_DARK_QUERY).matches ? "dark" : "light";
}

/** Único lugar que toca la clase `.dark` de un elemento raíz (`<html>`) — el acento (`data-theme`)
 * es un eje distinto y no se toca aquí. */
export function applyColorScheme(root: HTMLElement, resolved: ResolvedColorScheme): void {
  root.classList.toggle("dark", resolved === "dark");
}

/** Suscribe a cambios en vivo de la preferencia del sistema — sólo es relevante cuando la
 * preferencia guardada es `"system"`; el caller decide si la ignora en los otros dos casos. */
export function watchSystemColorScheme(
  onChange: (resolved: ResolvedColorScheme) => void,
): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const media = window.matchMedia(PREFERS_DARK_QUERY);
  const listener = (event: MediaQueryListEvent) => onChange(event.matches ? "dark" : "light");
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}

/**
 * Corrige `<html>` con el esquema/acento YA resueltos server-side, para las 3 rutas públicas
 * (tienda, cotización, tracking — Fase 60.13). El contenedor por-ruta (`.light`/`.dark` +
 * `data-theme`) basta para todo el contenido normal, pero Radix Dialog/Sheet (usado por
 * `CartDrawer`) porta su contenido a `document.body` por default — fuera del contenedor, así
 * que hereda lo que el script anti-FOUC de `layout.tsx` haya adivinado para ESTE navegador (el
 * default del proyecto si no hay `localStorage` previo), no lo que el TALLER configuró. Este
 * script corrige `<html>` directamente, cubriendo cualquier contenido porteado presente o
 * futuro sin tener que pasarle un `container` a cada Portal de Radix uno por uno.
 */
export function buildAppearanceCorrectionScript(
  resolved: ResolvedColorScheme,
  theme: string,
): string {
  return `document.documentElement.classList.toggle("dark",${JSON.stringify(resolved === "dark")});document.documentElement.setAttribute("data-theme",${JSON.stringify(theme)});`;
}
