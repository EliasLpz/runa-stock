import { describe, expect, it } from "vitest";
import { CONDITIONS, normalizeSerial, receiveDefaultFrom, stockDocId } from "./schema";

describe("inventario", () => {
  it("id de stock por producto, condición y ubicación", () => {
    expect(stockDocId("p1", "good", "main")).toBe("p1__good__main");
  });

  it("Fase 26: Nuevo va arriba de Bueno y la bodega elige con qué entra lo recibido", () => {
    expect(CONDITIONS.slice(0, 2)).toEqual(["new", "good"]);
    expect(stockDocId("p1", "new", "main")).toBe("p1__new__main");
    expect(receiveDefaultFrom(undefined)).toBe("good");
    expect(receiveDefaultFrom({})).toBe("good");
    expect(receiveDefaultFrom({ receiveCondition: "new" })).toBe("new");
    expect(receiveDefaultFrom({ receiveCondition: "detail" })).toBe("good");
  });

  it("serie como la teclea la pistola", () => {
    expect(normalizeSerial(" 5CD1234XYZ ")).toBe("5CD1234XYZ");
    expect(normalizeSerial("con espacio")).toBeNull();
    expect(normalizeSerial("a/b")).toBeNull();
  });
});
