import { describe, expect, it } from "vitest";
import { newProductFromQuery } from "./scanned";

describe("newProductFromQuery", () => {
  it("un código escaneado va como código, con el nombre por escribir", () => {
    expect(newProductFromQuery(" 7501234567890 ")).toEqual({
      name: "",
      barcodes: ["7501234567890"],
    });
  });

  it("lo que no son sólo dígitos es el nombre", () => {
    expect(newProductFromQuery("Cable USB-C 1m")).toEqual({ name: "Cable USB-C 1m", barcodes: [] });
    expect(newProductFromQuery("12345")).toEqual({ name: "12345", barcodes: [] });
  });
});
