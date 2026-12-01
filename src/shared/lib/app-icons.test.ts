import { describe, expect, it } from "vitest";
import { containRect, iconScale, transparentBackground, visibleLuminance } from "./app-icons";

describe("íconos de la app de la bodega", () => {
  it("el maskable deja margen para el recorte de Android; el de Apple sólo si es transparente", () => {
    expect(iconScale("maskable", true)).toBe(0.8);
    expect(iconScale("maskable", false)).toBeLessThan(0.8);
    expect(iconScale("apple", true)).toBe(1);
    expect(iconScale("apple", false)).toBe(0.8);
    expect(iconScale("any", false)).toBe(1);
  });

  it("centra la imagen sin deformarla", () => {
    expect(containRect(1000, 1000, 512, 1)).toEqual({ x: 0, y: 0, width: 512, height: 512 });
    // Un logo horizontal 2:1 queda a lo ancho, centrado en vertical.
    expect(containRect(400, 200, 192, 1)).toEqual({ x: 0, y: 48, width: 192, height: 96 });
    const inner = containRect(512, 512, 512, 0.8);
    expect(inner.width).toBeCloseTo(409.6);
    expect(inner.x).toBeCloseTo(51.2);
  });

  it("un logo transparente claro va sobre fondo oscuro; uno oscuro, sobre blanco", () => {
    const white = [255, 255, 255, 255, 0, 0, 0, 0];
    const black = [10, 10, 10, 255, 255, 255, 255, 0];
    expect(visibleLuminance(white)).toBeCloseTo(1);
    expect(visibleLuminance([0, 0, 0, 0])).toBeNull();
    expect(transparentBackground(visibleLuminance(white))).toBe("#09090b");
    expect(transparentBackground(visibleLuminance(black))).toBe("#ffffff");
    expect(transparentBackground(null)).toBe("#ffffff");
  });
});
