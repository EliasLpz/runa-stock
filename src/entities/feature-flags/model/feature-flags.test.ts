import { describe, expect, it } from "vitest";
import { DEFAULT_FEATURE_FLAGS, parseFeatureFlags } from "./feature-flags";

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
