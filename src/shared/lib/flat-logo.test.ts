import { describe, expect, it } from "vitest";
import { flatLogoBackground, hasTransparency } from "./flat-logo";

/** Pixeles RGBA repetidos `count` veces. */
function pixels(rgba: [number, number, number, number], count = 4): number[] {
  return Array.from({ length: count }, () => rgba).flat();
}

describe("logo plano (1.2.4)", () => {
  it("detecta transparencia", () => {
    expect(hasTransparency(pixels([0, 0, 0, 255]))).toBe(false);
    expect(hasTransparency([...pixels([0, 0, 0, 255]), 0, 0, 0, 0])).toBe(true);
  });

  it("un logo opaco no lleva fondo extra", () => {
    expect(flatLogoBackground(pixels([20, 30, 40, 255]))).toBeNull();
  });

  it("trazos negros sobre transparente van sobre blanco (no sobre negro)", () => {
    expect(flatLogoBackground([...pixels([0, 0, 0, 255]), ...pixels([0, 0, 0, 0], 12)])).toBe(
      "#ffffff",
    );
  });

  it("un logo blanco sobre transparente va sobre oscuro para no desaparecer", () => {
    const background = flatLogoBackground([
      ...pixels([255, 255, 255, 255]),
      ...pixels([0, 0, 0, 0], 12),
    ]);
    expect(background).not.toBe("#ffffff");
    expect(background).not.toBeNull();
  });
});
