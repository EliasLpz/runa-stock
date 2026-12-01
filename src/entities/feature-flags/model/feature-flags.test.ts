import { describe, expect, it } from "vitest";
import {
  DEFAULT_FEATURE_FLAGS,
  featureOverridesSchema,
  globalFlagPatch,
  globalFlagState,
  overrideState,
  parseFeaturePilots,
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
    const flags = resolveFeatureFlags(global, {
      featureOverrides: { enableSales: false, enableQuotations: true },
    });
    expect(flags.enableSales).toBe(false);
    expect(flags.enableQuotations).toBe(false);
    expect(flags.enableAssignments).toBe(true);
    expect(resolveFeatureFlags(global, null)).toEqual(global);
  });

  it("la aprobación de bodegas nuevas no se ajusta por bodega", () => {
    expect(WORKSPACE_FLAG_KEYS).not.toContain("requireWorkspaceApproval");
    const flags = resolveFeatureFlags(global, {
      featureOverrides: { requireWorkspaceApproval: false } as never,
    });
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

describe("piloto por bodega (Fase 18, D-18.1, tabla de §9.3)", () => {
  const off = { ...DEFAULT_FEATURE_FLAGS, ...globalFlagPatch("enableOnlinePayments", "off") };
  const pilot = { ...DEFAULT_FEATURE_FLAGS, ...globalFlagPatch("enableOnlinePayments", "pilot") };
  const on = { ...DEFAULT_FEATURE_FLAGS, ...globalFlagPatch("enableOnlinePayments", "on") };
  const inPilot = { featurePilots: ["enableOnlinePayments"] };
  const resolve = (global: typeof on, settings: Parameters<typeof resolveFeatureFlags>[1]) =>
    resolveFeatureFlags(global, settings).enableOnlinePayments;

  it("nace apagado para todos, también sin documento", () => {
    expect(DEFAULT_FEATURE_FLAGS.enableOnlinePayments).toBe(false);
    expect(DEFAULT_FEATURE_FLAGS.pilotEnableOnlinePayments).toBe(false);
    expect(resolve(parseFeatureFlags(undefined), inPilot)).toBe(false);
  });

  it("Apagado: nadie, ni las bodegas piloto (interruptor de incidentes)", () => {
    expect(globalFlagState(off, "enableOnlinePayments")).toBe("off");
    expect(resolve(off, inPilot)).toBe(false);
    expect(resolve(off, null)).toBe(false);
  });

  it("Sólo piloto: sólo las bodegas con la bandera en featurePilots", () => {
    expect(globalFlagState(pilot, "enableOnlinePayments")).toBe("pilot");
    expect(resolve(pilot, inPilot)).toBe(true);
    expect(resolve(pilot, { featurePilots: [] })).toBe(false);
    expect(resolve(pilot, null)).toBe(false);
  });

  it("Encendido: todas, con o sin piloto", () => {
    expect(globalFlagState(on, "enableOnlinePayments")).toBe("on");
    expect(resolve(on, null)).toBe(true);
    expect(resolve(on, inPilot)).toBe(true);
  });

  it("apagar la bodega gana también sobre su piloto (D-15.4)", () => {
    const settings = { ...inPilot, featureOverrides: { enableOnlinePayments: false } };
    expect(resolve(pilot, settings)).toBe(false);
    expect(resolve(on, settings)).toBe(false);
    expect(
      overrideState(settings.featureOverrides, "enableOnlinePayments", inPilot.featurePilots),
    ).toBe("off");
    expect(overrideState({}, "enableOnlinePayments", inPilot.featurePilots)).toBe("pilot");
    expect(overrideState({}, "enableSales", ["enableSales"])).toBe("inherited");
  });

  it("featurePilots sólo admite banderas con piloto", () => {
    expect(parseFeaturePilots(["enableOnlinePayments", "enableSales", 3])).toEqual([
      "enableOnlinePayments",
    ]);
    expect(parseFeaturePilots("enableOnlinePayments")).toEqual([]);
  });

  it("el piloto de una bandera no se cuela en otras", () => {
    const flags = resolveFeatureFlags(pilot, inPilot);
    expect(flags.enableSales).toBe(true);
    expect(flags.enablePaymentDetails).toBe(true);
  });
});
