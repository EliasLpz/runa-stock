import { describe, expect, it } from "vitest";
import {
  buildDirectionsUrl,
  buildMapMosaic,
  buildMapsSearchUrl,
  projectToWorldPixels,
  TILE_SIZE,
} from "./map-tiles";

const tileUrl = (z: number, x: number, y: number) => `${z}/${x}/${y}`;

describe("projectToWorldPixels", () => {
  it("pone el nulo de Greenwich y el ecuador en el centro exacto del mundo", () => {
    const worldSize = TILE_SIZE * 2 ** 3;
    const { x, y } = projectToWorldPixels(0, 0, 3);
    expect(x).toBeCloseTo(worldSize / 2, 6);
    expect(y).toBeCloseTo(worldSize / 2, 6);
  });

  it("crece hacia el este y hacia el sur", () => {
    const center = projectToWorldPixels(0, 0, 10);
    const southEast = projectToWorldPixels(-20, 40, 10);
    expect(southEast.x).toBeGreaterThan(center.x);
    expect(southEast.y).toBeGreaterThan(center.y);
  });

  it("acota los polos en vez de devolver infinito", () => {
    // Mercator diverge en ±90°. Sin el recorte, este cálculo saldría `Infinity` y el mosaico
    // entero se volvería NaN sin que nada lo dijera.
    const worldSize = TILE_SIZE * 2 ** 10;
    const north = projectToWorldPixels(90, 0, 10);
    const south = projectToWorldPixels(-90, 0, 10);
    expect(Number.isFinite(north.y)).toBe(true);
    expect(Number.isFinite(south.y)).toBe(true);
    // Quedan pegados a los bordes del mundo (salvo el ruido de coma flotante), no fuera de él.
    expect(north.y).toBeCloseTo(0, 3);
    expect(south.y).toBeCloseTo(worldSize, 3);
  });
});

describe("buildMapMosaic", () => {
  it("deja el punto pedido en el centro del recuadro", () => {
    const { markerLeft, markerTop } = buildMapMosaic({
      lat: 19.4326,
      lon: -99.1332,
      width: 320,
      height: 200,
      tileUrl,
    });
    expect(markerLeft).toBeCloseTo(160, 6);
    expect(markerTop).toBeCloseTo(100, 6);
  });

  it("pide las teselas justas para cubrir el recuadro y las coloca contiguas", () => {
    const { tiles } = buildMapMosaic({
      lat: 19.4326,
      lon: -99.1332,
      width: 320,
      height: 200,
      tileUrl,
    });
    // 320x200 nunca cabe en una sola tesela de 256, y con el punto centrado tampoco puede
    // necesitar más de 2x2.
    expect(tiles.length).toBeGreaterThanOrEqual(4);
    expect(tiles.length).toBeLessThanOrEqual(6);

    // Cada tesela empieza donde acaba la anterior: si la aritmética se desalineara, el mapa
    // saldría con costuras y nadie lo notaría leyendo el código.
    for (const tile of tiles) {
      expect((tile.left - tiles[0].left) % TILE_SIZE).toBeCloseTo(0, 6);
      expect((tile.top - tiles[0].top) % TILE_SIZE).toBeCloseTo(0, 6);
    }

    // El recuadro queda cubierto: alguna tesela empieza en o antes del origen, y alguna acaba en
    // o después del extremo.
    expect(Math.min(...tiles.map((tile) => tile.left))).toBeLessThanOrEqual(0);
    expect(Math.max(...tiles.map((tile) => tile.left + TILE_SIZE))).toBeGreaterThanOrEqual(320);
  });

  it("da la vuelta al mundo en el antimeridiano en vez de dejar un hueco", () => {
    const { tiles } = buildMapMosaic({
      lat: 0,
      lon: 179.999,
      zoom: 2,
      width: 320,
      height: 200,
      tileUrl,
    });
    const xs = tiles.map((tile) => Number(tile.url.split("/")[1]));
    // A zoom 2 hay 4 teselas por eje (0..3). Cruzando el antimeridiano tiene que aparecer la 0
    // junto a la 3, nunca una x fuera de rango.
    expect(xs.every((x) => x >= 0 && x < 4)).toBe(true);
    expect(new Set(xs).has(3)).toBe(true);
    expect(new Set(xs).has(0)).toBe(true);
  });

  it("omite las filas fuera del mundo cerca del polo", () => {
    const { tiles } = buildMapMosaic({
      lat: 85.05,
      lon: 0,
      zoom: 1,
      width: 320,
      height: 400,
      tileUrl,
    });
    const ys = tiles.map((tile) => Number(tile.url.split("/")[2]));
    expect(ys.every((y) => y >= 0 && y < 2)).toBe(true);
  });
});

describe("enlaces a Google Maps", () => {
  it("lleva a indicaciones cuando hay coordenadas", () => {
    expect(buildDirectionsUrl(19.4326, -99.1332)).toBe(
      "https://www.google.com/maps/dir/?api=1&destination=19.4326,-99.1332",
    );
  });

  it("escapa la dirección en la búsqueda por texto", () => {
    expect(buildMapsSearchUrl("Av. Reforma 100, CDMX")).toBe(
      "https://www.google.com/maps/search/?api=1&query=Av.%20Reforma%20100%2C%20CDMX",
    );
  });
});
