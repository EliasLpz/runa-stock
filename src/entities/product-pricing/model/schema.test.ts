import { describe, expect, it } from "vitest";
import { locationPriceFor, locationPriceId, locationPriceKey } from "./schema";

describe("precio del punto por condición", () => {
  it("la buena conserva el id de siempre y las demás llevan la condición", () => {
    expect(locationPriceId("plaza", "cable")).toBe("plaza__cable");
    expect(locationPriceId("plaza", "cable", "good")).toBe("plaza__cable");
    expect(locationPriceId("plaza", "cable", "detail")).toBe("plaza__cable__detail");
    expect(locationPriceKey("cable", "parts")).toBe("cable__parts");
  });

  it("cada condición lee sólo su precio", () => {
    const prices = { cable: 12000, cable__detail: 8000 };
    expect(locationPriceFor(prices, "cable")).toBe(12000);
    expect(locationPriceFor(prices, "cable", "detail")).toBe(8000);
    expect(locationPriceFor(prices, "cable", "parts")).toBeNull();
    expect(locationPriceFor(prices, "funda")).toBeNull();
  });
});
