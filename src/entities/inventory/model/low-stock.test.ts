import { describe, expect, it } from "vitest";
import {
  crossedLow,
  DEFAULT_LOW_STOCK_MIN,
  isLow,
  lowStockMinimum,
  parseAlertPrefs,
  parseStockAlertSettings,
  restockQty,
} from "./low-stock";

describe("Fase 24 · existencia baja", () => {
  it("mínimo propio o el de siempre; 0 apaga el aviso", () => {
    const settings = parseStockAlertSettings({ minimums: { cargador: 10, laptop: 0 } });
    expect(lowStockMinimum(settings, "cargador")).toBe(10);
    expect(lowStockMinimum(settings, "funda")).toBe(DEFAULT_LOW_STOCK_MIN);
    expect(isLow(0, lowStockMinimum(settings, "laptop"))).toBe(false);
    expect(parseStockAlertSettings({ minimums: { x: -1 } })).toEqual({ minimums: {} });
    expect(parseStockAlertSettings(undefined)).toEqual({ minimums: {} });
  });

  it("sólo avisa al cruzar hacia abajo", () => {
    expect(crossedLow(4, 3, 3)).toBe(true);
    expect(crossedLow(10, 0, 3)).toBe(true);
    expect(crossedLow(3, 2, 3)).toBe(false);
    expect(crossedLow(2, 5, 3)).toBe(false);
    expect(crossedLow(5, 0, 0)).toBe(false);
  });

  it("surtir hasta el doble del mínimo", () => {
    expect(restockQty(1, 3)).toBe(5);
    expect(restockQty(0, 10)).toBe(20);
    expect(restockQty(-2, 3)).toBe(6);
    expect(restockQty(8, 3)).toBe(1);
  });

  it("preferencias encendidas por omisión", () => {
    expect(parseAlertPrefs(undefined)).toEqual({ lowStockPush: true, lowStockEmail: true });
    expect(parseAlertPrefs({ lowStockEmail: false })).toEqual({
      lowStockPush: true,
      lowStockEmail: false,
    });
  });
});
