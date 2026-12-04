import { describe, expect, it } from "vitest";
import {
  catalogFeedXml,
  feedItem,
  feedSummary,
  isValidGtin,
  parseProductParam,
  productUrl,
  type FeedListing,
} from "./feed";

const store = {
  title: "CDR Store",
  businessName: "CDR",
  storeUrl: "https://stock.cdr-store.mx/tienda",
};

function listing(overrides: Partial<FeedListing> = {}): FeedListing {
  return {
    productId: "p1",
    condition: "good",
    name: "Cargador USB-C 20W",
    category: "Cargadores",
    image: "https://firebasestorage.googleapis.com/x.jpg?alt=media&token=1",
    qty: 3,
    priceCents: 19_900,
    publicPriceCents: null,
    ...overrides,
  };
}

describe("Fase 23 · archivo de catálogo", () => {
  it("GTIN: sólo códigos reales con dígito verificador, nada interno", () => {
    expect(isValidGtin("4006381333931")).toBe(true);
    expect(isValidGtin("036000291452")).toBe(true);
    expect(isValidGtin("96385074")).toBe(true);
    expect(isValidGtin("4006381333932")).toBe(false);
    expect(isValidGtin("2000000000015")).toBe(false);
    expect(isValidGtin("0200000000005")).toBe(false);
    expect(isValidGtin("ABC123")).toBe(false);
    expect(isValidGtin("12345")).toBe(false);
    expect(isValidGtin("00000000")).toBe(false);
  });

  it("enlace a la ficha del producto, ida y vuelta", () => {
    const url = productUrl(store.storeUrl, "p1", "detail");
    expect(url).toBe("https://stock.cdr-store.mx/tienda?producto=p1__detail");
    expect(parseProductParam(new URL(url).searchParams.get("producto"))).toEqual({
      productId: "p1",
      condition: "detail",
    });
    expect(parseProductParam("p9")).toEqual({ productId: "p9", condition: null });
    expect(parseProductParam("")).toBeNull();
  });

  it("renglón: precio con tachado, marca, GTIN y calidad", () => {
    const item = feedItem(store, listing({ publicPriceCents: 24_900 }), {
      brand: "Steren",
      model: "CEL-520",
      barcodes: ["INT-1", "4006381333931"],
    });
    // Fase 26: "Bueno" es usado en buen estado; sólo Nuevo sale como `new`.
    expect(item).toMatchObject({
      id: "p1-good",
      title: "Cargador USB-C 20W",
      condition: "used",
      priceCents: 24_900,
      salePriceCents: 19_900,
      brand: "Steren",
      gtin: "4006381333931",
      mpn: "CEL-520",
      identifierExists: true,
      link: "https://stock.cdr-store.mx/tienda?producto=p1__good",
    });
    expect(item!.description).toContain("Marca: Steren");

    const used = feedItem(store, listing({ condition: "detail" }), {
      brand: null,
      model: null,
      barcodes: ["2000000000015"],
    });
    expect(used).toMatchObject({
      title: "Cargador USB-C 20W · Con detalle",
      condition: "used",
      priceCents: 19_900,
      salePriceCents: null,
      brand: "CDR",
      gtin: null,
      identifierExists: false,
    });
  });

  it("Fase 26: lo nuevo sale como new, con su precio público tachado", () => {
    const item = feedItem(store, listing({ condition: "new", publicPriceCents: 24_900 }), {
      brand: "Steren",
      model: null,
      barcodes: [],
    });
    expect(item).toMatchObject({
      id: "p1-new",
      title: "Cargador USB-C 20W · Nuevo",
      condition: "new",
      salePriceCents: 19_900,
      link: "https://stock.cdr-store.mx/tienda?producto=p1__new",
    });
    expect(item!.description).toContain("Estado: Nuevo");
  });

  it("sin precio o sin foto no sale; el resumen lo cuenta", () => {
    const rows = [
      listing(),
      listing({ productId: "p2", priceCents: null }),
      listing({ productId: "p3", image: null }),
    ];
    expect(feedItem(store, rows[1]!, undefined)).toBeNull();
    expect(feedSummary(rows)).toEqual({ included: 1, noPrice: 1, noImage: 1 });
  });

  it("XML válido y escapado", () => {
    const xml = catalogFeedXml(
      { ...store, title: "Tienda <CDR> & Co" },
      [listing({ name: 'Audífonos "Pro" & más' }), listing({ productId: "p2", priceCents: null })],
      new Map([["p1", { brand: null, model: null, barcodes: [] }]]),
    );
    expect(xml).toContain('xmlns:g="http://base.google.com/ns/1.0"');
    expect(xml).toContain("<title>Tienda &lt;CDR&gt; &amp; Co</title>");
    expect(xml).toContain("<g:title>Audífonos &quot;Pro&quot; &amp; más</g:title>");
    expect(xml).toContain("<g:price>199.00 MXN</g:price>");
    expect(xml).toContain("<g:identifier_exists>no</g:identifier_exists>");
    expect(xml).toContain("producto=p1__good");
    expect(xml).not.toContain("p2-good");
    expect(xml.match(/<item>/g)).toHaveLength(1);
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    expect(doc.getElementsByTagName("parsererror")).toHaveLength(0);
  });
});
