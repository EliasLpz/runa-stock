import { MapPin } from "lucide-react";
import { buildDirectionsUrl, buildMapsSearchUrl, type MapLocation } from "@/shared/lib/map-tiles";
import { cn } from "@/shared/lib/utils";

/**
 * Dirección de una ficha como enlace a Google Maps (Ajustes 3): con punto fijado en el mapa abre
 * la ruta hasta ahí (y lo marca con el alfiler); sólo con texto, la búsqueda de esa dirección.
 */
export function AddressLink({
  address,
  location,
  className,
}: {
  address: string | null;
  location: MapLocation | null;
  className?: string;
}) {
  const text = address ?? location?.label ?? null;
  if (!text) return <span className={className}>—</span>;
  const href = location ? buildDirectionsUrl(location.lat, location.lon) : buildMapsSearchUrl(text);
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn("inline-flex min-w-0 items-center gap-1 hover:underline", className)}
      title={location ? "Cómo llegar" : "Buscar en el mapa"}
    >
      {location && <MapPin className="size-3.5 shrink-0 text-primary-text" aria-hidden />}
      <span className="min-w-0 truncate">{text}</span>
    </a>
  );
}
