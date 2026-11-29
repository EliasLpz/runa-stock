import { describe, expect, it } from "vitest";
import {
  canSeeCost,
  canSeeDirectPrice,
  canSeeModule,
  canWriteModule,
  getModuleAccess,
} from "./permissions";

describe("matriz §9.2", () => {
  it("sólo el admin de la bodega principal ve compras con costos y asienta pagos", () => {
    expect(canWriteModule("purchaseOrders", "main", "admin")).toBe(true);
    expect(getModuleAccess("purchaseOrders", "main", "operaciones")).toBe("read");
    expect(canSeeModule("purchaseOrders", "main", "ventas")).toBe(false);
    expect(canSeeModule("purchaseOrders", "papas", "admin")).toBe(false);
    expect(canWriteModule("payments", "main", "admin")).toBe(true);
    expect(canSeeModule("payments", "papas", "admin")).toBe(false);
  });

  it("en un punto, ventas vende y operaciones recibe, y ninguno ve el equipo", () => {
    expect(canWriteModule("sales", "papas", "ventas")).toBe(true);
    expect(canSeeModule("sales", "papas", "operaciones")).toBe(false);
    expect(canWriteModule("locationInventory", "papas", "operaciones")).toBe(true);
    expect(canSeeModule("team", "papas", "ventas")).toBe(false);
    expect(canWriteModule("team", "papas", "admin")).toBe(true);
  });

  it("sin rol en la ubicación no hay acceso a nada", () => {
    expect(canSeeModule("dashboard", "main", null)).toBe(false);
  });
});

describe("catálogo (Fase 3)", () => {
  it("lo edita admin u operaciones de la principal; el punto sólo lo lee", () => {
    expect(canWriteModule("catalog", "main", "operaciones")).toBe(true);
    expect(getModuleAccess("catalog", "main", "ventas")).toBe("read");
    expect(getModuleAccess("catalog", "papas", "ventas")).toBe("read");
    expect(canSeeModule("suppliers", "papas", "admin")).toBe(false);
  });

  it("precio directo para admin/ventas de la principal; costo sólo para el admin", () => {
    expect(canSeeDirectPrice("main", "ventas")).toBe(true);
    expect(canSeeDirectPrice("main", "operaciones")).toBe(false);
    expect(canSeeDirectPrice("papas", "admin")).toBe(false);
    expect(canSeeCost("main", "admin")).toBe(true);
    expect(canSeeCost("main", "ventas")).toBe(false);
  });

  it("los clientes siguen a ventas en cada ubicación", () => {
    expect(canWriteModule("customers", "papas", "ventas")).toBe(true);
    expect(canSeeModule("customers", "papas", "operaciones")).toBe(false);
  });
});
