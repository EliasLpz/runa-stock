import { describe, expect, it } from "vitest";
import { fitWithin } from "./image-compress";

describe("fitWithin", () => {
  it("reduce al lado más largo conservando la proporción", () => {
    expect(fitWithin(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(1080, 1920, 1600)).toEqual({ width: 900, height: 1600 });
  });

  it("nunca agranda una imagen chica", () => {
    expect(fitWithin(800, 600, 1600)).toEqual({ width: 800, height: 600 });
  });

  it("medidas inválidas dan cero", () => {
    expect(fitWithin(0, 100, 1600)).toEqual({ width: 0, height: 0 });
  });
});
