/**
 * Slugs que ninguna bodega puede tomar: el username es el primer segmento de la URL del panel
 * (`/{username}/...`), así que cualquier ruta de primer nivel de la app tiene que estar aquí o
 * una bodega llamada igual la taparía. Al crear una ruta de primer nivel, agrégala.
 */
export const RESERVED_USERNAMES: ReadonlySet<string> = new Set([
  "admin",
  "api",
  "login",
  "logout",
  "registro",
  "reset-password",
  "legal",
  "privacidad",
  "terminos",
  "tienda",
  "store",
  "ticket",
  "tickets",
  "cotizacion",
  "quote",
  "inicio",
  "dashboard",
  "settings",
  "ajustes",
  "soporte",
  "guia",
  "ayuda",
  "baja",
  "demo",
  "runa",
  "runa-stock",
  "runastock",
  "www",
  "_next",
  "null",
  "undefined",
]);

export function isReservedUsername(slug: string): boolean {
  return RESERVED_USERNAMES.has(slug);
}
