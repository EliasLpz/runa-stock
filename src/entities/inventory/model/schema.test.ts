import { describe, expect, it } from "vitest";
import { normalizeSerial, stockDocId } from "./schema";

describe("inventario", () => {
  it("id de stock por producto, condición y ubicación", () => {
    expect(stockDocId("p1", "good", "main")).toBe("p1__good__main");
  });

  it("serie como la teclea la pistola", () => {
    expect(normalizeSerial(" 5CD1234XYZ ")).toBe("5CD1234XYZ");
    expect(normalizeSerial("con espacio")).toBeNull();
    expect(normalizeSerial("a/b")).toBeNull();
  });
});
