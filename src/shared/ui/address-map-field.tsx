"use client";

import { ChevronRight, Loader2, MapPin, Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { authedFetch } from "@/shared/api/authed-fetch";
import { buildDirectionsUrl, type MapLocation } from "@/shared/lib/map-tiles";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { StaticMap } from "@/shared/ui/static-map";

type GeocodeResult = { label: string; lat: number; lon: number };

/** Lo que tarda alguien en dejar de teclear una calle. */
const DEBOUNCE_MS = 500;

/**
 * Buscador de dirección con mapa, **opcional** (Ajustes 3, igual que Runa Forge). Sin ubicación la
 * ficha queda como antes y la dirección escrita sigue mandando en los PDF.
 *
 * **Elegir es un acto explícito**: el buscador propone y hasta que alguien toca un resultado no se
 * guarda nada. Un alfiler adivinado acabaría siendo el lugar al que alguien sale a entregar.
 */
export function AddressMapField({
  value,
  onChange,
  disabled,
  addressHint,
}: {
  value: MapLocation | null;
  onChange: (next: MapLocation | null) => void;
  disabled?: boolean;
  /** Lo que hay escrito en «Dirección»: atajo para buscarlo sin volver a teclearlo. */
  addressHint?: string;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GeocodeResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Sólo gana la respuesta de la última consulta: una lenta de «Av. Ju» no pisa a «Av. Juárez».
  const latestQuery = useRef("");

  const isQueryable = query.trim().length >= 3;
  const visibleResults = isQueryable ? results : [];
  const visibleError = isQueryable ? error : null;

  useEffect(() => {
    const trimmed = query.trim();
    latestQuery.current = trimmed;
    if (trimmed.length < 3) return;
    const timer = setTimeout(() => {
      void (async () => {
        setIsSearching(true);
        setError(null);
        try {
          const payload = await authedFetch<{ results?: GeocodeResult[] }>(
            `/api/geocode?q=${encodeURIComponent(trimmed)}`,
          );
          if (latestQuery.current !== trimmed) return;
          setResults(payload.results ?? []);
        } catch (searchError) {
          if (latestQuery.current !== trimmed) return;
          setResults([]);
          setError(
            searchError instanceof Error ? searchError.message : "No se pudo buscar la dirección.",
          );
        } finally {
          if (latestQuery.current === trimmed) setIsSearching(false);
        }
      })();
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query]);

  function select(result: GeocodeResult) {
    onChange({ lat: result.lat, lon: result.lon, label: result.label.slice(0, 300) });
    setQuery("");
    setResults([]);
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-background/50 p-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs text-muted-foreground uppercase">Ubicación en el mapa (opcional)</p>
          <p className="text-xs text-muted-foreground">
            Para saber dónde queda y abrir la ruta en Google Maps.
          </p>
        </div>
        {value && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disabled}
            onClick={() => onChange(null)}
          >
            <X />
            Quitar
          </Button>
        )}
      </div>

      {value ? (
        <div className="flex flex-col gap-2">
          <StaticMap lat={value.lat} lon={value.lon} label={value.label} width={300} height={160} />
          <p className="text-xs text-muted-foreground">{value.label}</p>
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <a href={buildDirectionsUrl(value.lat, value.lon)} target="_blank" rel="noreferrer">
                <MapPin />
                Cómo llegar
              </a>
            </Button>
            <span className="font-mono text-[11px] text-muted-foreground">
              {value.lat.toFixed(5)}, {value.lon.toFixed(5)}
            </span>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Calle y número, colonia, ciudad…"
                className="h-8 pl-8 text-sm"
                disabled={disabled}
                aria-label="Buscar la dirección en el mapa"
              />
              {isSearching && (
                <Loader2 className="absolute top-1/2 right-2.5 size-3.5 -translate-y-1/2 animate-spin text-muted-foreground" />
              )}
            </div>
            {addressHint && addressHint.trim().length >= 3 && !query && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={disabled}
                onClick={() => setQuery(addressHint.trim())}
              >
                Usar la dirección
              </Button>
            )}
          </div>

          {visibleError && <p className="text-xs text-destructive">{visibleError}</p>}

          {visibleResults.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <p className="text-[11px] text-muted-foreground">
                <span className="font-mono">{visibleResults.length}</span>{" "}
                {visibleResults.length === 1 ? "coincidencia" : "coincidencias"} · elige la correcta
                para fijarla en el mapa
              </p>
              <ul className="max-h-48 divide-y divide-border overflow-y-auto rounded-md border border-border bg-card">
                {visibleResults.map((result) => (
                  <li key={`${result.lat},${result.lon}`}>
                    <button
                      type="button"
                      onClick={() => select(result)}
                      className="group flex w-full cursor-pointer items-center gap-2 px-2.5 py-2 text-left text-xs transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      <MapPin className="size-3.5 shrink-0 text-muted-foreground" />
                      <span className="min-w-0 flex-1">{result.label}</span>
                      <ChevronRight className="size-3.5 shrink-0 text-muted-foreground group-hover:text-foreground" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {!isSearching && !visibleError && visibleResults.length === 0 && isQueryable && (
            <p className="text-xs text-muted-foreground">
              Sin coincidencias. Prueba con la calle y la ciudad, sin el número interior.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
