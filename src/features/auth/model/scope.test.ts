import { describe, expect, it } from "vitest";
import { belongsToWorkspace, ownWorkspaceIds } from "./scope";

const membership = (workspaceId: string) => ({
  workspaceId,
  workspaceName: workspaceId,
  workspaceUsername: workspaceId,
  status: "active" as const,
});

describe("login acotado a la bodega del dominio", () => {
  it("entran el dueño y sus miembros", () => {
    const none = { memberships: [] };
    expect(belongsToWorkspace(none, "cdr", "cdr")).toBe(true);
    expect(belongsToWorkspace({ memberships: [membership("cdr")] }, "u1", "cdr")).toBe(true);
  });

  it("el dueño de otra bodega que es miembro de un punto de ésta sí entra", () => {
    expect(belongsToWorkspace({ memberships: [membership("cdr")] }, "hector", "cdr")).toBe(true);
  });

  it("alguien de otra bodega no", () => {
    expect(belongsToWorkspace({ memberships: [membership("otra")] }, "u1", "cdr")).toBe(false);
  });

  it("el super admin tampoco: por la tienda ajena no entra (hotfix 1.0.1)", () => {
    // Antes `isPlatformAdmin` bastaba y el login de la tienda lo metía a esa bodega.
    const admin = { isPlatformAdmin: true, memberships: [] };
    expect(belongsToWorkspace(admin, "elias", "seed-presentacion")).toBe(false);
    expect(belongsToWorkspace(admin, "elias", "elias")).toBe(true);
  });
});

describe("bodegas propias de la cuenta", () => {
  it("la suya (si la tiene) y las que la invitaron", () => {
    expect(
      ownWorkspaceIds({ hasOwnWorkspace: true, memberships: [membership("w1")] }, "u1"),
    ).toEqual(["u1", "w1"]);
    expect(
      ownWorkspaceIds({ hasOwnWorkspace: false, memberships: [membership("w1")] }, "u1"),
    ).toEqual(["w1"]);
  });
});
