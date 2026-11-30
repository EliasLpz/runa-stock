/**
 * Mosaico de un mapa estático, sin librería de mapas (Ajustes 3, igual que Runa Forge).
 *
 * ## Por qué no hay Leaflet ni un iframe
 *
 * Lo que hace falta enseñar es «aquí está»: un recuadro, un alfiler, y nada que tocar.
 * Un mapa interactivo trae consigo su librería, su hoja de estilos y su propio ciclo de vida en
 * React; un `<iframe>` de OpenStreetMap trae una página entera de terceros dentro de la nuestra y
 * obliga a abrirle hueco en la CSP (`frame-src`). Las dos son respuestas grandes para una
 * pregunta pequeña.
 *
 * Lo que sí hace falta es aritmética: dado un punto y un nivel de zoom, **qué imágenes de 256×256
 * pedir y dónde colocarlas** para que el punto caiga exactamente en el centro del recuadro. Eso es
 * la proyección de Mercator esférica, son veinte líneas, y se puede probar.
 *
 * El resultado son `<img>` normales — una entrada en `img-src` y nada más — y un alfiler
 * posicionado en el centro. La atribución a OpenStreetMap la pone el componente que las pinta:
 * los datos son ODbL y su licencia exige el crédito visible.
 */

/** Lado de un mosaico en píxeles. Es el estándar de facto de las teselas web (OSM incluido). */
export const TILE_SIZE = 256;

/**
 * Zoom por defecto de una ficha: barrio reconocible, calles con nombre. Más cerca
 * (18-19) y sólo se ve la manzana, sin contexto de en qué parte de la ciudad está; más lejos
 * (12-13) y el alfiler cae sobre una mancha gris sin utilidad.
 */
export const DEFAULT_MAP_ZOOM = 15;

export type MapTile = {
  /** URL de la tesela. */
  url: string;
  /** Posición dentro del recuadro, en píxeles desde su esquina superior izquierda. */
  left: number;
  top: number;
  key: string;
};

export type MapMosaic = {
  tiles: MapTile[];
  /** Píxel del recuadro donde cae el punto pedido — el centro, salvo por el redondeo. */
  markerLeft: number;
  markerTop: number;
};

/** Coordenada del mundo en píxeles al nivel `zoom`, con el origen arriba a la izquierda. */
export function projectToWorldPixels(
  lat: number,
  lon: number,
  zoom: number,
): { x: number; y: number } {
  const worldSize = TILE_SIZE * 2 ** zoom;
  // La latitud se acota a los ±85.0511° que Mercator puede representar: más allá la proyección
  // diverge y el cálculo saldría infinito en vez de fallar de forma visible.
  const clampedLat = Math.min(85.05112878, Math.max(-85.05112878, lat));
  const sinLat = Math.sin((clampedLat * Math.PI) / 180);
  return {
    x: ((lon + 180) / 360) * worldSize,
    y: (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * worldSize,
  };
}

/**
 * Las teselas que cubren un recuadro de `width`×`height` centrado en el punto dado.
 *
 * `tileUrl` se inyecta para no atar esta aritmética a un proveedor concreto: quien la use decide
 * de dónde bajan las imágenes, y las pruebas no tienen que conocer ninguna URL real.
 */
export function buildMapMosaic({
  lat,
  lon,
  zoom = DEFAULT_MAP_ZOOM,
  width,
  height,
  tileUrl,
}: {
  lat: number;
  lon: number;
  zoom?: number;
  width: number;
  height: number;
  tileUrl: (z: number, x: number, y: number) => string;
}): MapMosaic {
  const center = projectToWorldPixels(lat, lon, zoom);
  const originX = center.x - width / 2;
  const originY = center.y - height / 2;

  const tilesPerAxis = 2 ** zoom;
  const firstTileX = Math.floor(originX / TILE_SIZE);
  const lastTileX = Math.floor((originX + width - 1) / TILE_SIZE);
  const firstTileY = Math.floor(originY / TILE_SIZE);
  const lastTileY = Math.floor((originY + height - 1) / TILE_SIZE);

  const tiles: MapTile[] = [];
  for (let tileY = firstTileY; tileY <= lastTileY; tileY += 1) {
    // Fuera del rango vertical no hay mundo que pedir (los polos): se omite la fila en vez de
    // pedir una tesela que el servidor devolvería como 404.
    if (tileY < 0 || tileY >= tilesPerAxis) continue;
    for (let tileX = firstTileX; tileX <= lastTileX; tileX += 1) {
      // El eje horizontal sí da la vuelta al mundo: en el antimeridiano la tesela correcta es la
      // del otro extremo, no un hueco.
      const wrappedX = ((tileX % tilesPerAxis) + tilesPerAxis) % tilesPerAxis;
      tiles.push({
        url: tileUrl(zoom, wrappedX, tileY),
        left: tileX * TILE_SIZE - originX,
        top: tileY * TILE_SIZE - originY,
        key: `${tileX}:${tileY}`,
      });
    }
  }

  return { tiles, markerLeft: center.x - originX, markerTop: center.y - originY };
}

/**
 * Enlace a Google Maps **en modo indicaciones**, no en modo ver-el-punto.
 *
 * Es el modo que contesta la pregunta por la que existe el enlace —«¿cuánto tardo en llevárselo?»—
 * y el que Google resuelve mejor que nosotros: sale del sitio donde esté quien lo abre, con
 * tráfico en vivo. Un enlace de búsqueda dejaría a quien lo abre haciendo un clic más para lo mismo.
 */
export function buildDirectionsUrl(lat: number, lon: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`;
}

/** Búsqueda por texto, para una ficha con dirección escrita pero sin coordenadas. */
export function buildMapsSearchUrl(address: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
}

/** Punto elegido en el mapa: lo guarda una ficha del Directorio junto a su dirección escrita. */
export type MapLocation = { lat: number; lon: number; label: string };
