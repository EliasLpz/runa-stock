import { describe, expect, it } from "vitest";
import { AA_TEXT, AA_UI, contrastRatio } from "@/shared/lib/contrast";
import {
  branchLabels,
  DEFAULT_THEME,
  parseTheme,
  SCHEME_SURFACES,
  themeCss,
  themeVars,
  themeWarnings,
} from "./theme";

describe("marca de la bodega", () => {
  it("sin colores se queda el tema de Runa Stock", () => {
    expect(parseTheme(undefined)).toEqual(DEFAULT_THEME);
    expect(parseTheme({ primary: "rojo" })).toEqual(DEFAULT_THEME);
    expect(themeCss(DEFAULT_THEME)).toBeNull();
  });

  it("los tokens del primario pasan AA en los dos esquemas, aunque el color no", () => {
    const theme = parseTheme({ primary: "#FACC15" });
    expect(theme.primary).toBe("#facc15");
    const { light, dark } = themeVars(theme);
    expect(light["--primary"]).toBe("#facc15");
    expect(
      contrastRatio(light["--primary-text"], SCHEME_SURFACES.light.background),
    ).toBeGreaterThanOrEqual(AA_TEXT);
    expect(contrastRatio(light["--primary"], light["--primary-foreground"])).toBeGreaterThanOrEqual(
      AA_TEXT,
    );
    expect(contrastRatio(dark["--primary-text"], SCHEME_SURFACES.dark.card)).toBeGreaterThanOrEqual(
      AA_TEXT,
    );
    expect(contrastRatio(dark["--primary"], SCHEME_SURFACES.dark.card)).toBeGreaterThanOrEqual(
      AA_UI,
    );
  });

  it("avisa sin bloquear cuando el color se lee poco", () => {
    const warnings = themeWarnings(parseTheme({ primary: "#facc15", accent: "#fef08a" }));
    expect(warnings.some((warning) => warning.tone === "warning")).toBe(true);
    expect(warnings.some((warning) => warning.text.includes("acento"))).toBe(true);
    expect(themeWarnings(parseTheme({ primary: "#0f766e" }))).toEqual([]);
  });

  it("el CSS sólo lleva los tokens elegidos, en <html> y en la tienda", () => {
    const css = themeCss(parseTheme({ primary: "#2563eb", secondary: "#9333ea" }))!;
    expect(css).toContain("html:root:not(.dark){--primary:#2563eb;");
    expect(css).toContain("html.dark{");
    expect(css).toContain(".runa-brand.light{");
    expect(css).toContain("--secondary:");
    expect(css).not.toContain("--accent:");
  });

  it("los puntos se llaman como diga el dueño", () => {
    expect(branchLabels({})).toEqual({ singular: "Punto", plural: "Puntos" });
    expect(
      branchLabels({ labels: { branchSingular: "Sucursal", branchPlural: "Sucursales" } }),
    ).toEqual({ singular: "Sucursal", plural: "Sucursales" });
  });
});
