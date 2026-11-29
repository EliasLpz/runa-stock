import { describe, expect, it } from "vitest";
import { initialWorkspaceStatus, nextWorkspaceStatus } from "./schema";

describe("estado de bodega", () => {
  it("nace pendiente con el flag de aprobación encendido (D-9) y activa con él apagado", () => {
    expect(initialWorkspaceStatus(true)).toBe("pending");
    expect(initialWorkspaceStatus(false)).toBe("active");
  });

  it.each([
    ["pending", "approve", "active"],
    ["pending", "suspend", "suspended"],
    ["active", "suspend", "suspended"],
    ["suspended", "reactivate", "active"],
  ] as const)("%s + %s → %s", (from, action, to) => {
    expect(nextWorkspaceStatus(from, action)).toBe(to);
  });

  it.each([
    ["active", "approve"],
    ["suspended", "approve"],
    ["active", "reactivate"],
    ["pending", "reactivate"],
    ["suspended", "suspend"],
  ] as const)("%s + %s no es una transición válida", (from, action) => {
    expect(nextWorkspaceStatus(from, action)).toBeNull();
  });
});
