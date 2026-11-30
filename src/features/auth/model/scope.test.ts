import { describe, expect, it } from "vitest";
import { belongsToWorkspace } from "./scope";

const membership = (workspaceId: string) => ({
  workspaceId,
  workspaceName: workspaceId,
  workspaceUsername: workspaceId,
  status: "active" as const,
});

describe("login acotado a la bodega del dominio", () => {
  it("entran el dueño, sus miembros y el super admin", () => {
    const none = { isPlatformAdmin: false, memberships: [] };
    expect(belongsToWorkspace(none, "cdr", "cdr")).toBe(true);
    expect(belongsToWorkspace({ ...none, memberships: [membership("cdr")] }, "u1", "cdr")).toBe(
      true,
    );
    expect(belongsToWorkspace({ ...none, isPlatformAdmin: true }, "elias", "cdr")).toBe(true);
  });

  it("alguien de otra bodega no", () => {
    expect(
      belongsToWorkspace(
        { isPlatformAdmin: false, memberships: [membership("otra")] },
        "u1",
        "cdr",
      ),
    ).toBe(false);
  });
});
