import { describe, expect, it } from "vitest";
import { createDedupe, readScannerMode, writeScannerMode } from "./preference";

describe("escáner", () => {
  it("recuerda la preferencia del dispositivo", () => {
    expect(readScannerMode()).toBe("gun");
    writeScannerMode("camera");
    expect(readScannerMode()).toBe("camera");
    writeScannerMode("gun");
  });

  it("la cámara no repite el mismo código en ráfaga", () => {
    const accept = createDedupe(1500);
    expect(accept("750", 0)).toBe(true);
    expect(accept("750", 500)).toBe(false);
    expect(accept("751", 600)).toBe(true);
    expect(accept("750", 700)).toBe(true);
    expect(accept("750", 3000)).toBe(true);
  });
});
