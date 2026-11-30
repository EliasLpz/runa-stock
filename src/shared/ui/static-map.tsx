"use client";

import { MapPin } from "lucide-react";
import { buildMapMosaic, DEFAULT_MAP_ZOOM, TILE_SIZE } from "@/shared/lib/map-tiles";
import { cn } from "@/shared/lib/utils";

/**
 * Teselas de OpenStreetMap. Su política de uso pide crédito visible, nada de descargas masivas y
 * un `Referer` real — las tres se cumplen: es un puñado de imágenes por ficha,
 * pedidas por el navegador desde nuestro dominio, con la atribución debajo.
 */
function osmTileUrl(z: number, x: number, y: number): string {
  return `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
}

/**
 * Mapa de sólo lectura: un recuadro con el punto en el centro (Ajustes 3, igual que Runa Forge).
 *
 * No es interactivo a propósito. Contesta «¿dónde está esto?» de un vistazo y deja el resto —la
 * ruta, el tiempo de traslado, el callejero— a Google Maps, que es a donde lleva el enlace de al
 * lado y donde ya se sabe moverse. Un mapa a medio interactuar (arrastra pero no busca, con
 * zoom pero sin capas) es peor que uno que no lo intenta.
 *
 * **Siempre claro, en los dos esquemas.** Las teselas de OSM son un mapa impreso: no existen en
 * versión oscura y filtrarlas por CSS produce un verde enfermo y un texto ilegible. Se acepta el
 * contraste con el panel en oscuro, que es lo que hace cualquier mapa incrustado.
 */
export function StaticMap({
  lat,
  lon,
  label,
  width = 320,
  height = 180,
  zoom = DEFAULT_MAP_ZOOM,
  className,
}: {
  lat: number;
  lon: number;
  /** Se usa como texto alternativo; es la dirección que se eligió. */
  label: string;
  width?: number;
  height?: number;
  zoom?: number;
  className?: string;
}) {
  const { tiles, markerLeft, markerTop } = buildMapMosaic({
    lat,
    lon,
    zoom,
    width,
    height,
    tileUrl: osmTileUrl,
  });

  return (
    <figure className={cn("flex flex-col gap-1", className)}>
      <div
        // El azul es el del agua en el estilo de OSM, no una eleccion de paleta: es lo que se ve
        // mientras cargan las teselas y en los bordes, y cualquier token del tema cantaria contra
        // el mapa. Por eso tampoco cambia entre esquema claro y oscuro.
        className="relative max-w-full overflow-hidden rounded-lg border border-border bg-[#aad3df]"
        style={{ width, height }}
        role="img"
        aria-label={`Mapa de ${label}`}
      >
        {tiles.map((tile) => (
          /* Tesela de un tercero, sin `next/image`: son 256x256 exactos, ya vienen de un CDN y
             optimizarlas obligaria a proxearlas por nuestra instancia. */
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={tile.key}
            src={tile.url}
            alt=""
            width={TILE_SIZE}
            height={TILE_SIZE}
            loading="lazy"
            className="pointer-events-none absolute max-w-none select-none"
            style={{ left: tile.left, top: tile.top }}
          />
        ))}
        {/* El alfiler apunta con su punta, no con su centro: de ahí el desplazamiento vertical
            entero de su alto y el de medio ancho. */}
        <MapPin
          className="absolute size-7 text-primary-text drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]"
          fill="currentColor"
          strokeWidth={1.5}
          style={{ left: markerLeft - 14, top: markerTop - 28 }}
          aria-hidden
        />
      </div>
      <figcaption className="text-[10px] text-muted-foreground">
        ©{" "}
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-2 hover:text-foreground"
        >
          Colaboradores de OpenStreetMap
        </a>
      </figcaption>
    </figure>
  );
}
