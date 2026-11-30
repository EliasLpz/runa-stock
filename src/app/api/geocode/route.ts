import { NextResponse } from "next/server";
import { logger } from "@/shared/lib/logger";
import { consumeRateSlot } from "@/shared/lib/rate-limit";
import { verifyRequestUser } from "@/shared/lib/verifyRequestUser";

/**
 * Búsqueda de direcciones para las fichas del Directorio (Ajustes 3, igual que Runa Forge).
 *
 * Se apoya en **Nominatim**, el geocodificador de OpenStreetMap: gratuito y sin llave. Su política
 * de uso sólo se puede cumplir desde el servidor:
 * 1. Exige un `User-Agent` que identifique a la aplicación; el navegador no deja fijarlo.
 * 2. Como máximo una petición por segundo por aplicación: aquí hay un sitio donde contarlas, y la
 *    misma búsqueda no vuelve a salir a la red en un día.
 * 3. Atribución visible, que la pone el mapa (`StaticMap`).
 *
 * De paso, la dirección que se teclea no sale con la IP de quien la escribe. **Exige sesión**: sin
 * ella sería un proxy abierto de Nominatim con nuestro nombre, y un abuso ajeno nos bloquearía.
 */
const NOMINATIM_ENDPOINT = "https://nominatim.openstreetmap.org/search";

function userAgent(): string {
  const site = process.env.NEXT_PUBLIC_APP_URL;
  return site ? `RunaStock/1.0 (+${site})` : "RunaStock/1.0";
}

/** Dar de alta fichas no necesita más; teclear una dirección son 3-4 búsquedas. */
const SEARCHES_PER_HOUR_PER_USER = 60;
const HOUR_MS = 60 * 60 * 1000;
const MAX_RESULTS = 5;

type NominatimPlace = { display_name?: unknown; lat?: unknown; lon?: unknown };
export type GeocodeResult = { label: string; lat: number; lon: number };

export async function GET(request: Request) {
  const uid = await verifyRequestUser(request);
  if (!uid) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

  const query = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 200);
  // Menos de tres letras no acota nada.
  if (query.length < 3) return NextResponse.json({ results: [] });

  const slot = consumeRateSlot(`geocode:${uid}`, SEARCHES_PER_HOUR_PER_USER, HOUR_MS);
  if (!slot.allowed) {
    return NextResponse.json(
      { error: "Demasiadas búsquedas seguidas. Intenta en un momento." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(slot.retryAfterMs / 1000)) } },
    );
  }

  const url = new URL(NOMINATIM_ENDPOINT);
  url.searchParams.set("q", query);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", String(MAX_RESULTS));
  url.searchParams.set("addressdetails", "0");
  // El idioma de los resultados, no un filtro de países.
  url.searchParams.set("accept-language", "es");

  try {
    const upstream = await fetch(url, {
      headers: { "User-Agent": userAgent(), Accept: "application/json" },
      next: { revalidate: 60 * 60 * 24 },
    });
    if (!upstream.ok) {
      logger.serverError("GET /api/geocode", new Error(`Nominatim respondió ${upstream.status}`));
      return NextResponse.json(
        { error: "El buscador de direcciones no respondió." },
        { status: 502 },
      );
    }
    const places: unknown = await upstream.json();
    const results: GeocodeResult[] = (Array.isArray(places) ? places : [])
      .map((place: NominatimPlace) => ({
        label: typeof place.display_name === "string" ? place.display_name : "",
        lat: Number(place.lat),
        lon: Number(place.lon),
      }))
      // Lo incompleto se descarta: un `NaN` guardado rompería el mapa mucho después.
      .filter(
        (result) =>
          result.label !== "" && Number.isFinite(result.lat) && Number.isFinite(result.lon),
      )
      .slice(0, MAX_RESULTS);
    return NextResponse.json({ results });
  } catch (error) {
    logger.serverError("GET /api/geocode", error);
    return NextResponse.json(
      { error: "El buscador de direcciones no respondió." },
      { status: 502 },
    );
  }
}
