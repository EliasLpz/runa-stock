import { describe, expect, it } from "vitest";
import {
  AA_TEXT,
  colorScale,
  contrastRatio,
  ensureContrast,
  hexToRgb,
  normalizeHex,
  readableOn,
  relativeLuminance,
} from "./contrast";

describe("contraste WCAG", () => {
  it("normaliza y lee hex", () => {
    expect(normalizeHex("#ABC")).toBe("#aabbcc");
    expect(normalizeHex("0f766e")).toBe("#0f766e");
    expect(normalizeHex("rojo")).toBeNull();
    expect(hexToRgb("#ff0000")).toEqual({ r: 255, g: 0, b: 0 });
  });

  it("calcula luminancia y razón como la especificación", () => {
    expect(relativeLuminance("#000000")).toBe(0);
    expect(relativeLuminance("#ffffff")).toBe(1);
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#ffffff", "#ffffff")).toBe(1);
    // Teal 700 sobre el fondo claro del panel (DESIGN_SYSTEM): ~5.3:1.
    expect(contrastRatio("#0f766e", "#fafafa")).toBeGreaterThan(5);
  });

  it("elige el texto legible encima de un color", () => {
    expect(readableOn("#0f766e")).toBe("#ffffff");
    expect(readableOn("#fde047")).toBe("#09090b");
  });

  it("ajusta un color hasta AA sin cambiar si ya pasa", () => {
    expect(ensureContrast("#0f766e", "#fafafa", AA_TEXT)).toBe("#0f766e");
    const yellow = ensureContrast("#facc15", "#fafafa", AA_TEXT);
    expect(contrastRatio(yellow, "#fafafa")).toBeGreaterThanOrEqual(AA_TEXT);
    const navy = ensureContrast("#1e3a8a", "#09090b", AA_TEXT);
    expect(contrastRatio(navy, "#09090b")).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it("genera una escala de 11 pasos de claro a oscuro", () => {
    const scale = colorScale("#2563eb");
    expect(scale).not.toBeNull();
    expect(Object.keys(scale!)).toHaveLength(11);
    expect(relativeLuminance(scale![50])).toBeGreaterThan(relativeLuminance(scale![500]));
    expect(relativeLuminance(scale![500])).toBeGreaterThan(relativeLuminance(scale![950]));
    expect(colorScale("nada")).toBeNull();
  });
});
