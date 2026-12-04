import { describe, expect, it } from "vitest";
import {
  copyName,
  duplicateProductInput,
  normalizeBarcode,
  productDisplayName,
  productInputSchema,
  productSchema,
  type Product,
} from "./schema";

const product: Product = {
  id: "p1",
  name: "Bocina",
  brand: "Sonora",
  model: "BX-200",
  category: "Bocinas",
  barcodes: ["7501234567890"],
  supplierId: "s1",
  images: ["https://x/1.webp"],
  publicPriceCents: 650000,
  serialized: true,
  notes: null,
  onlineVisible: true,
  createdAt: 1,
  archivedAt: null,
};

describe("producto", () => {
  it("acepta lo que teclea una pistola y rechaza espacios o `/`", () => {
    expect(normalizeBarcode(" 7501234567890\n")).toBe("7501234567890");
    expect(normalizeBarcode("ABC-123_x")).toBe("ABC-123_x");
    expect(normalizeBarcode("12 34")).toBeNull();
    expect(normalizeBarcode("a/b")).toBeNull();
    expect(normalizeBarcode("")).toBeNull();
    expect(normalizeBarcode("x".repeat(65))).toBeNull();
  });

  it("duplicar no hereda códigos ni fotos", () => {
    const copy = duplicateProductInput(product, 700000);
    expect(copy.barcodes).toEqual([]);
    expect(copy).not.toHaveProperty("images");
    expect(copy.name).toBe("Bocina (copia)");
    expect(copy.directPriceCents).toBe(700000);
    expect(copy.serialized).toBe(true);
    expect(copy.onlineVisible).toBe(false);
  });

  it("un producto de antes, sin el campo, se vende en línea", () => {
    const { onlineVisible: _omit, ...legacy } = product;
    void _omit;
    expect(productSchema.parse(legacy).onlineVisible).toBe(true);
  });

  it("valida precios capturados en pesos", () => {
    const base = {
      name: "Cable",
      brand: "",
      model: "",
      category: "",
      supplierId: "",
      directPrice: "",
      wholesalePrice: "",
      wholesaleMinQty: "",
      serialized: false,
      notes: "",
      onlineVisible: true,
      barcodes: [],
    };
    expect(productInputSchema.safeParse({ ...base, publicPrice: "1,250.50" }).success).toBe(true);
    expect(productInputSchema.safeParse({ ...base, publicPrice: "12.345" }).success).toBe(false);
  });

  it("el mayoreo va con precio y piezas, desde 2", () => {
    const base = {
      name: "Cable",
      brand: "",
      model: "",
      category: "",
      supplierId: "",
      publicPrice: "100",
      directPrice: "90",
      serialized: false,
      notes: "",
      onlineVisible: true,
      barcodes: [],
    };
    const parse = (wholesalePrice: string, wholesaleMinQty: string) =>
      productInputSchema.safeParse({ ...base, wholesalePrice, wholesaleMinQty }).success;
    expect(parse("", "")).toBe(true);
    expect(parse("80", "5")).toBe(true);
    expect(parse("80", "")).toBe(false);
    expect(parse("", "5")).toBe(false);
    expect(parse("80", "1")).toBe(false);
  });

  it("nombre para mostrar", () => {
    expect(productDisplayName(product)).toBe("Bocina · Sonora BX-200");
    expect(productDisplayName({ name: "Cable", brand: null, model: null })).toBe("Cable");
  });
});

describe("copyName", () => {
  it("numera las copias para que no se repita el nombre", () => {
    expect(copyName("Bocina", [])).toBe("Bocina (copia)");
    expect(copyName("Bocina", ["Bocina (copia)"])).toBe("Bocina (copia 2)");
    expect(copyName("Bocina (copia)", ["Bocina (copia)", "bocina (copia 2)"])).toBe(
      "Bocina (copia 3)",
    );
  });
});
