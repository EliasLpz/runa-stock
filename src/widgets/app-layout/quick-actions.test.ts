import { describe, expect, it } from "vitest";
import { canSeeModule, canWriteModule, type AppModule } from "@/entities/team";
import type { LocationRole } from "@/entities/location";
import { homeActions, MAX_HOME_ACTIONS, type QuickActionContext } from "./quick-actions";

function context(location: "main" | "norte", role: LocationRole): QuickActionContext {
  return {
    atMain: location === "main",
    open: (module: AppModule) => canSeeModule(module, location, role),
    write: (module: AppModule) => canWriteModule(module, location, role),
    seesCosts: location === "main" && role === "admin",
  };
}
const keys = (ctx: QuickActionContext) => homeActions(ctx).map((action) => action.key);

describe("¿Qué quieres hacer? por rol (Fase 28)", () => {
  it("dueño: vender y meter mercancía primero, máximo seis", () => {
    const actions = keys(context("main", "admin"));
    expect(actions.slice(0, 2)).toEqual(["vender", "entrada"]);
    expect(actions).toContain("producto");
    expect(actions.length).toBeLessThanOrEqual(MAX_HOME_ACTIONS);
  });

  it("vendedor de un punto: vender, existencias, cotizar y pedir surtido", () => {
    expect(keys(context("norte", "ventas"))).toEqual([
      "vender",
      "existencias",
      "cotizar",
      "surtido",
    ]);
  });

  it("operaciones de un punto no vende", () => {
    expect(keys(context("norte", "operaciones"))).toEqual(["existencias", "surtido"]);
  });

  it("ventas de la principal no mete mercancía sin orden (lleva costo)", () => {
    expect(keys(context("main", "ventas"))).not.toContain("entrada");
  });
});
