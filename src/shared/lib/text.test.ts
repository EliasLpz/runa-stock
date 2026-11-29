import { describe, expect, it } from "vitest";
import { matchesSearch, toNullableText } from "./text";

describe("text", () => {
  it("vacío es null", () => {
    expect(toNullableText("  ")).toBeNull();
    expect(toNullableText(" Steren ")).toBe("Steren");
  });

  it("busca por palabras sin importar acentos ni orden", () => {
    expect(matchesSearch("camara hp", ["Cámara web", "HP"])).toBe(true);
    expect(matchesSearch("dell", ["Cámara web", "HP"])).toBe(false);
    expect(matchesSearch("", ["x"])).toBe(true);
  });
});
