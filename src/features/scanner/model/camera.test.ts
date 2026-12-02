import { describe, expect, it } from "vitest";
import { CameraUnsupportedError, cameraErrorMessage, pickMainBackCamera } from "./camera";

const cam = (deviceId: string, label: string) => ({ deviceId, label, kind: "videoinput" as const });

describe("cámara del escáner", () => {
  it("elige la trasera principal (camera2 0) cuando hay varias", () => {
    expect(
      pickMainBackCamera([
        cam("frontal", "camera2 1, facing front"),
        cam("angular", "camera2 2, facing back"),
        cam("principal", "camera2 0, facing back"),
        cam("tele", "camera2 3, facing back"),
      ]),
    ).toBe("principal");
  });

  it("no cambia nada con una sola trasera o etiquetas desconocidas", () => {
    expect(pickMainBackCamera([cam("a", "camera2 0, facing back")])).toBeNull();
    expect(
      pickMainBackCamera([cam("a", "Back Camera"), cam("b", "Back Ultra Wide Camera")]),
    ).toBeNull();
    expect(pickMainBackCamera([])).toBeNull();
  });

  it("explica por qué no abrió la cámara", () => {
    expect(cameraErrorMessage(new DOMException("x", "NotAllowedError"))).toMatch(/permiso/);
    expect(cameraErrorMessage(new DOMException("x", "NotReadableError"))).toMatch(/ocupada/);
    expect(cameraErrorMessage(new CameraUnsupportedError())).toMatch(/Chrome o Safari/);
    expect(cameraErrorMessage(new Error("raro"))).toMatch(/Safari/);
  });
});
