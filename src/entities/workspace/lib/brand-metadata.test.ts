import { describe, expect, it } from "vitest";
import { brandDescription, brandMetadata, type BrandMeta } from "./brand-metadata";

const meta: BrandMeta = {
  workspaceId: "w1",
  slug: "cdr",
  name: "CDR Store",
  logoUrl: "https://firebasestorage.googleapis.com/v0/b/x/o/workspaces%2Fw1%2Fbranding%2Flogo.webp",
  shareDescription: null,
};

describe("brandMetadata", () => {
  it("usa el nombre de la bodega en título, Open Graph y Twitter, sin Runa Stock", () => {
    const result = brandMetadata(meta);
    expect(result.title).toEqual({ absolute: "CDR Store", template: "%s · CDR Store" });
    expect(result.applicationName).toBe("CDR Store");
    expect(result.openGraph).toMatchObject({ siteName: "CDR Store", title: "CDR Store" });
    expect(result.twitter).toMatchObject({ card: "summary", title: "CDR Store" });
    expect(result.appleWebApp).toMatchObject({ title: "CDR Store" });
    expect(JSON.stringify(result)).not.toContain("Runa");
  });

  it("pone el logo como imagen de la vista previa y la omite si no hay", () => {
    expect(brandMetadata(meta).openGraph?.images).toEqual([
      { url: meta.logoUrl, alt: "CDR Store" },
    ]);
    expect(brandMetadata({ ...meta, logoUrl: null }).openGraph?.images).toBeUndefined();
  });

  it("usa la descripción de la bodega o, sin ella, una general (1.2.3)", () => {
    expect(brandDescription(meta)).toBe("Sitio oficial de CDR Store.");
    const custom = { ...meta, shareDescription: "Celulares y accesorios en CDMX." };
    expect(brandDescription(custom)).toBe("Celulares y accesorios en CDMX.");
    expect(brandMetadata(custom).openGraph).toMatchObject({
      description: "Celulares y accesorios en CDMX.",
    });
  });
});
