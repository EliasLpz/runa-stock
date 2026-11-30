import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { parseTheme, scopedThemeCss } from "../model/theme";
import { BrandFrame, BrandStyle } from "./BrandFrame";

const orange = parseTheme({ primary: "#f97316" });

describe("la marca de una bodega no se queda pegada (hotfix 1.0.1)", () => {
  it("BrandStyle pinta el documento sólo mientras está montado", () => {
    const view = render(<BrandStyle theme={orange} />);
    expect(document.head.querySelectorAll("style[data-runa-brand]")).toHaveLength(1);
    view.unmount();
    expect(document.head.querySelectorAll("style[data-runa-brand]")).toHaveLength(0);
  });

  it("el CSS que BrandFrame deja en el árbol sólo alcanza a su contenedor, nunca a <html>", () => {
    const { container } = render(<BrandFrame theme={orange}>tienda</BrandFrame>);
    const frame = container.querySelector("[data-brand]");
    const key = frame?.getAttribute("data-brand");
    expect(key).toBeTruthy();
    const css = container.querySelector("style")?.textContent ?? "";
    expect(css).not.toContain("html:root");
    expect(css).not.toMatch(/(^|\})html\.dark\{/);
    expect(css).toContain(`[data-brand="${key}"]`);
  });

  it("sin colores no hay CSS", () => {
    expect(scopedThemeCss(parseTheme(undefined), "[data-brand]")).toBeNull();
    const { container } = render(<BrandFrame theme={null}>tienda</BrandFrame>);
    expect(container.querySelector("style")).toBeNull();
  });
});
