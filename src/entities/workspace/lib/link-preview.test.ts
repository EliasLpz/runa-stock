import { describe, expect, it } from "vitest";
import { isPreviewBot, linkPreviewHtml } from "./link-preview";

const META = {
  workspaceId: "charly",
  slug: "cdr",
  name: `Carlos "CDR" <Store>`,
  logoUrl: null,
  shareDescription: null,
};

describe("vista previa de enlaces (1.2.1)", () => {
  it("reconoce a WhatsApp, Facebook y Telegram, no a un navegador", () => {
    expect(isPreviewBot("WhatsApp/2.23.20.0 A")).toBe(true);
    expect(isPreviewBot("facebookexternalhit/1.1")).toBe(true);
    expect(isPreviewBot("TelegramBot (like TwitterBot)")).toBe(true);
    expect(
      isPreviewBot(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36",
      ),
    ).toBe(false);
    expect(isPreviewBot(null)).toBe(false);
  });

  it("todo va en el <head>, escapado, con el nombre de la bodega", () => {
    const html = linkPreviewHtml(META, "https://stock.cdr-store.mx/");
    const head = html.slice(0, html.indexOf("</head>"));
    expect(head).toContain("<title>Carlos &quot;CDR&quot; &lt;Store&gt;</title>");
    expect(head).toContain(
      '<meta property="og:title" content="Carlos &quot;CDR&quot; &lt;Store&gt;">',
    );
    expect(head).toContain('<meta property="og:url" content="https://stock.cdr-store.mx/">');
    expect(head).toContain("Sitio oficial de Carlos &quot;CDR&quot; &lt;Store&gt;.");
    expect(head).not.toContain("og:image");
    expect(html).not.toContain("Runa");
  });

  it("con descripción propia, la usa escapada (1.2.3)", () => {
    const html = linkPreviewHtml(
      { ...META, shareDescription: "Ofertas <hoy> & más" },
      "https://x/",
    );
    expect(html).toContain(
      '<meta property="og:description" content="Ofertas &lt;hoy&gt; &amp; más">',
    );
  });

  it("con logo o ícono, lleva og:image", () => {
    const html = linkPreviewHtml({ ...META, logoUrl: "https://x/a.png?a=1&b=2" }, "https://x/");
    expect(html).toContain('<meta property="og:image" content="https://x/a.png?a=1&amp;b=2">');
  });
});
