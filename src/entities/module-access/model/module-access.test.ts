import { describe, expect, it } from "vitest";
import { DEFAULT_FEATURE_FLAGS } from "@/entities/feature-flags/model/feature-flags";
import {
  BLOCKABLE_MODULES,
  MODULE_GROUPS,
  parseBlockedModules,
  resolveModuleBlock,
  ungroupedModules,
} from "./module-access";

const base = {
  flags: DEFAULT_FEATURE_FLAGS,
  blockedModules: [],
  locationId: "main",
  role: "admin",
} as const;

describe("módulos por cuenta (Fase 19)", () => {
  it("abierto con bandera, cuenta y rol en orden", () => {
    expect(resolveModuleBlock({ ...base, module: "sales" })).toBeNull();
  });

  it("la bandera gana sobre la cuenta y el rol", () => {
    const flags = { ...DEFAULT_FEATURE_FLAGS, enableSales: false };
    expect(
      resolveModuleBlock({
        ...base,
        module: "sales",
        flags,
        blockedModules: ["sales"],
        role: null,
      }),
    ).toBe("flag");
  });

  it("la cuenta gana sobre el rol", () => {
    expect(
      resolveModuleBlock({ ...base, module: "sales", blockedModules: ["sales"], role: null }),
    ).toBe("account");
  });

  it("sin rol en la ubicación, o sin ubicación, es `role`", () => {
    expect(resolveModuleBlock({ ...base, module: "suppliers", locationId: "b1" })).toBe("role");
    expect(resolveModuleBlock({ ...base, module: "dashboard", locationId: null })).toBe("role");
  });

  it("un módulo sin bandera sólo se apaga por cuenta o rol", () => {
    const flags = { ...DEFAULT_FEATURE_FLAGS, enableSales: false };
    expect(resolveModuleBlock({ ...base, module: "catalog", flags })).toBeNull();
    expect(resolveModuleBlock({ ...base, module: "catalog", blockedModules: ["catalog"] })).toBe(
      "account",
    );
  });

  it("parseBlockedModules ignora basura y repetidos y ordena como el menú", () => {
    expect(parseBlockedModules(["sales", "x", 3, "dashboard", "sales", "payments"])).toEqual([
      "dashboard",
      "sales",
    ]);
    expect(parseBlockedModules(undefined)).toEqual([]);
    expect(parseBlockedModules("sales")).toEqual([]);
  });

  it("todo módulo está en un grupo o excluido a propósito, y ninguno se repite", () => {
    expect(ungroupedModules()).toEqual([]);
    const all = MODULE_GROUPS.flatMap((group) => group.modules);
    expect(new Set(all).size).toBe(all.length);
    expect(BLOCKABLE_MODULES).toEqual(all);
  });
});
