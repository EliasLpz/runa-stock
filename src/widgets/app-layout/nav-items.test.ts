import { describe, expect, it } from "vitest";
import { NAV_GROUPS, NAV_ITEMS, splitMobileTabs, type NavItem } from "./nav-items";

const pick = (...keys: string[]): NavItem[] => NAV_ITEMS.filter((item) => keys.includes(item.key));
const keys = (items: NavItem[]) => items.map((item) => item.key);

describe("menú por tareas (Fase 28)", () => {
  it("cada entrada cae en una sección que existe y sin íconos repetidos", () => {
    const groups = new Set<string>(NAV_GROUPS.map((group) => group.key));
    for (const item of NAV_ITEMS) expect(groups.has(item.group)).toBe(true);
    const icons = NAV_ITEMS.map((item) => item.icon);
    expect(new Set(icons).size).toBe(icons.length);
  });

  it("Inventario ya no es entrada propia: lo cubre Existencias", () => {
    expect(NAV_ITEMS.some((item) => item.key === "inventario")).toBe(false);
    const stock = NAV_ITEMS.find((item) => item.key === "existencias");
    expect(stock?.matchPaths).toContain("/inventario");
  });
});

describe("pestañas del teléfono por rol", () => {
  it("dueño: Inicio, Ventas, Existencias y Compras; Más sin repetirlas", () => {
    const all = NAV_ITEMS.filter((item) => item.key !== "admin");
    const { tabs, more } = splitMobileTabs(all);
    expect(keys(tabs)).toEqual(["inicio", "ventas", "existencias", "compras"]);
    expect(more.some((item) => tabs.includes(item))).toBe(false);
    expect(tabs.length + more.length).toBe(all.length);
  });

  it("vendedor de un punto: Existencias a un toque", () => {
    const { tabs } = splitMobileTabs(
      pick(
        "inicio",
        "ventas",
        "cotizaciones",
        "tickets",
        "existencias",
        "solicitudes",
        "clientes",
        "ajustes",
      ),
    );
    expect(keys(tabs)).toEqual(["inicio", "ventas", "existencias", "cotizaciones"]);
  });

  it("con cinco o menos caben todas, ordenadas por tarea", () => {
    const { tabs, more } = splitMobileTabs(pick("inicio", "tickets", "existencias", "solicitudes"));
    expect(keys(tabs)).toEqual(["inicio", "existencias", "tickets", "solicitudes"]);
    expect(more).toEqual([]);
  });
});
