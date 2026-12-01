/**
 * Dominios de prueba **sólo en desarrollo** (`NEXT_PUBLIC_DEV_DOMAINS`): simulan un dominio propio
 * sin dar de alta nada en `domains`. Formato `host=enlace`, separados por coma:
 * `demo.localhost=seed-presentacion`. Chrome y Edge mandan `*.localhost` a la máquina propia, así
 * que `http://demo.localhost:3000` se comporta como el dominio de esa bodega.
 *
 * En un build de producción se ignora aunque la variable exista: un dominio de verdad siempre pasa
 * por el alta del super admin (D-14.1).
 */
export function parseDevDomains(value: string | undefined): Map<string, string> {
  const map = new Map<string, string>();
  for (const entry of (value ?? "").split(",")) {
    const [host, slug] = entry.split("=").map((part) => part.trim().toLowerCase());
    if (host && slug) map.set(host, slug);
  }
  return map;
}

/** El mapa vigente: vacío en producción. */
export function devDomains(): Map<string, string> {
  if (process.env.NODE_ENV === "production") return new Map();
  return parseDevDomains(process.env.NEXT_PUBLIC_DEV_DOMAINS);
}

/** Hosts de prueba de una bodega (por su enlace), para enseñarlos en Tienda en línea. */
export function devHostsFor(slug: string): string[] {
  return [...devDomains()]
    .filter(([, target]) => target === slug)
    .map(([host]) => host)
    .sort();
}
