import { afterEach, describe, expect, it, vi } from "vitest";
import { applyColorScheme, resolveColorScheme } from "./color-scheme";

function mockMatchMedia(matches: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockImplementation((query: string) => ({
      matches,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

describe("resolveColorScheme (Fase 60.13)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("devuelve el valor tal cual para las preferencias explícitas", () => {
    expect(resolveColorScheme("light")).toBe("light");
    expect(resolveColorScheme("dark")).toBe("dark");
  });

  it("resuelve 'system' contra prefers-color-scheme cuando el dispositivo prefiere oscuro", () => {
    mockMatchMedia(true);
    expect(resolveColorScheme("system")).toBe("dark");
  });

  it("resuelve 'system' contra prefers-color-scheme cuando el dispositivo prefiere claro", () => {
    mockMatchMedia(false);
    expect(resolveColorScheme("system")).toBe("light");
  });
});

describe("applyColorScheme (Fase 60.13)", () => {
  it("agrega la clase .dark cuando el esquema resuelto es oscuro", () => {
    const root = document.createElement("html");
    applyColorScheme(root, "dark");
    expect(root.classList.contains("dark")).toBe(true);
  });

  it("quita la clase .dark cuando el esquema resuelto es claro", () => {
    const root = document.createElement("html");
    root.classList.add("dark");
    applyColorScheme(root, "light");
    expect(root.classList.contains("dark")).toBe(false);
  });
});
