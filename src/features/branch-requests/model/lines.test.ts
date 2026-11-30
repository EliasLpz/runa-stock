import { describe, expect, it } from "vitest";
import { addRequestLine, setRequestQty } from "./lines";

describe("líneas de una solicitud", () => {
  it("agrega, suma y quita", () => {
    const cable = { productId: "cable", name: "Cable", condition: "good" as const };
    let lines = addRequestLine([], cable);
    lines = addRequestLine(lines, cable);
    expect(lines).toEqual([
      { productId: "cable", productName: "Cable", condition: "good", qty: 2 },
    ]);
    lines = addRequestLine(lines, { ...cable, condition: "detail" });
    expect(lines).toHaveLength(2);
    lines = setRequestQty(lines, lines[0], 0);
    expect(lines.map((line) => line.condition)).toEqual(["detail"]);
  });

  it("pide cualquier condición que se asigna, pero no lo que está en reparación", () => {
    expect(addRequestLine([], { productId: "x", name: "X", condition: "parts" })).toHaveLength(1);
    expect(addRequestLine([], { productId: "x", name: "X", condition: "in_repair" })).toEqual([]);
  });
});
