import { describe, expect, it } from "vitest";
import { diffBarcodes } from "./gallery";

describe("diffBarcodes", () => {
  it("separa los códigos nuevos de los que se quitaron", () => {
    expect(diffBarcodes(["a", "b"], ["b", "c"])).toEqual({ toAssign: ["c"], toRelease: ["a"] });
    expect(diffBarcodes([], [])).toEqual({ toAssign: [], toRelease: [] });
  });
});
