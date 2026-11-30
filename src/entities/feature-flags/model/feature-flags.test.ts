import { describe, expect, it } from "vitest";
import {
  DEFAULT_FEATURE_FLAGS,
  featureOverridesSchema,
  overrideState,
  parseFeatureFlags,
  parseFeatureOverrides,
  resolveFeatureFlags,
  WORKSPACE_FLAG_KEYS,
} from "./feature-flags";

describe("parseFeatureFlags", () => {
  it("sin documento devuelve los defaults, con la aprobación de bodegas encendida (D-9)", () => {
    expect(parseFeatureFlags(undefined)).toEqual(DEFAULT_FEATURE_FLAGS);
    expect(parseFeatureFlags(undefined).requireWorkspaceApproval).toBe(true);
  });

  it("respeta los booleanos guardados e ignora basura", () => {
    const flags = parseFeatureFlags({ requireWorkspaceApproval: false, enableSales: "no" });
    expect(flags.requireWorkspaceApproval).toBe(false);
    expect(flags.enableSales).toBe(true);
  });
});

describe("banderas por bodega (D-15.1)", () => {
  const global = { ...DEFAULT_FEATURE_FLAGS, enableQuotations: false };

  it("la bodega sólo apaga; el apagado global gana siempre (D-15.4)", () => {
    const flags = resolveFeatureFlags(global, { enableSales: false, enableQuotations: true });
    expect(flags.enableSales).toBe(false);
    expect(flags.enableQuotations).toBe(false);
    expect(flags.enableAssignments).toBe(true);
    expect(resolveFeatureFlags(global, null)).toEqual(global);
  });

  it("la aprobación de bodegas nuevas no se ajusta por bodega", () => {
    expect(WORKSPACE_FLAG_KEYS).not.toContain("requireWorkspaceApproval");
    const flags = resolveFeatureFlags(global, {
      requireWorkspaceApproval: false,
    } as never);
    expect(flags.requireWorkspaceApproval).toBe(true);
    expect(featureOverridesSchema.safeParse({ requireWorkspaceApproval: false }).success).toBe(
      false,
    );
  });

  it("lee el mapa crudo ignorando basura y dice si hereda o está fijada", () => {
    const overrides = parseFeatureOverrides({ enableSales: false, enableStorefronts: "sí", x: 1 });
    expect(overrides).toEqual({ enableSales: false });
    expect(parseFeatureOverrides(null)).toEqual({});
    expect(overrideState(overrides, "enableSales")).toBe("off");
    expect(overrideState({ enableSales: true }, "enableSales")).toBe("inherited");
    expect(overrideState(overrides, "enableQuotations")).toBe("inherited");
  });
});
