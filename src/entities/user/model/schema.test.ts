import { describe, expect, it } from "vitest";
import { buildDefaultUserProfile, isPlatformAdmin, userProfileSchema } from "./schema";

describe("perfil de usuario", () => {
  it("nace sin roles, activo y sin aceptación legal (lo que las reglas exigen)", () => {
    const profile = buildDefaultUserProfile({
      uid: "u1",
      email: "a@b.mx",
      username: "bodega-norte",
      displayName: null,
      now: 1,
    });
    expect(profile.roles).toEqual([]);
    expect(profile.status).toBe("active");
    expect(profile.legalAcceptedAt).toBeNull();
    expect(userProfileSchema.safeParse(profile).success).toBe(true);
  });

  it("sólo `admin` es super admin", () => {
    expect(isPlatformAdmin({ roles: ["admin"] })).toBe(true);
    expect(isPlatformAdmin({ roles: [] })).toBe(false);
    expect(isPlatformAdmin(null)).toBe(false);
  });
});
