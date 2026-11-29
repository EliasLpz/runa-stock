import { describe, expect, it } from "vitest";
import {
  duplicateProductInput,
  normalizeBarcode,
  productDisplayName,
  productInputSchema,
  type Product,
} from "./schema";

const product: Product = {
  id: "p1",
  name: "Laptop",
  brand: "HP",
  model: "240 G8",
  category: "Laptops",
  barcodes: ["7501234567890"],
  supplierId: "s1",
  images: ["https://x/1.webp"],
  publicPriceCents: 650000,
  serialized: true,
  notes: null,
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
    expect(copy.name).toBe("Laptop (copia)");
    expect(copy.directPriceCents).toBe(700000);
    expect(copy.serialized).toBe(true);
  });

  it("valida precios capturados en pesos", () => {
    const base = {
      name: "Cable",
      brand: "",
      model: "",
      category: "",
      supplierId: "",
      directPrice: "",
      serialized: false,
      notes: "",
      barcodes: [],
    };
    expect(productInputSchema.safeParse({ ...base, publicPrice: "1,250.50" }).success).toBe(true);
    expect(productInputSchema.safeParse({ ...base, publicPrice: "12.345" }).success).toBe(false);
  });

  it("nombre para mostrar", () => {
    expect(productDisplayName(product)).toBe("Laptop · HP 240 G8");
    expect(productDisplayName({ name: "Cable", brand: null, model: null })).toBe("Cable");
  });
});
