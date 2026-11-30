import { describe, expect, it } from "vitest";
import type { EnsuredAccount } from "../api/ensure-account";
import { resolveHomeSlug } from "./home-slug";

const base: EnsuredAccount = {
  username: "persona",
  isPlatformAdmin: false,
  memberships: [],
  hasOwnWorkspace: true,
  ownWorkspacePending: false,
  inviteNeedsVerification: false,
};
const invited = {
  ...base,
  memberships: [
    {
      workspaceId: "w1",
      workspaceUsername: "bodega-demo",
      workspaceName: "Bodega Demo",
    },
  ],
} as unknown as EnsuredAccount;

describe("resolveHomeSlug", () => {
  it("con bodega propia aprobada entra a la suya o a la última visitada", () => {
    expect(resolveHomeSlug(base, null)).toBe("persona");
    expect(resolveHomeSlug(invited, "bodega-demo")).toBe("bodega-demo");
    expect(resolveHomeSlug(invited, null)).toBe("persona");
  });

  it("si la suya sigue en revisión y lo invitaron, entra a la que lo invitó", () => {
    const pending = { ...invited, ownWorkspacePending: true };
    expect(resolveHomeSlug(pending, null)).toBe("bodega-demo");
    expect(resolveHomeSlug(pending, "persona")).toBe("bodega-demo");
  });

  it("sin bodega propia ni invitaciones aceptadas, su username", () => {
    expect(resolveHomeSlug({ ...base, hasOwnWorkspace: false }, null)).toBe("persona");
  });

  it("una bodega ajena recordada (la que revisó el super admin) nunca es el inicio (hotfix 1.0.1)", () => {
    const admin = { ...base, isPlatformAdmin: true };
    expect(resolveHomeSlug(admin, "seed-presentacion")).toBe("persona");
    expect(resolveHomeSlug(invited, "seed-presentacion")).toBe("persona");
    expect(resolveHomeSlug({ ...base, hasOwnWorkspace: false }, "seed-presentacion")).toBe(
      "persona",
    );
  });
});
