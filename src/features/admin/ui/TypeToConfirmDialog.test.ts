import { describe, expect, it } from "vitest";
import { matchesConfirmation } from "./TypeToConfirmDialog";

describe("matchesConfirmation", () => {
  it("el enlace se escribe tal cual (sin espacios de más)", () => {
    expect(matchesConfirmation("cdr", "cdr")).toBe(true);
    expect(matchesConfirmation("  cdr ", "cdr")).toBe(true);
    expect(matchesConfirmation("CDR", "cdr")).toBe(false);
    expect(matchesConfirmation("cd", "cdr")).toBe(false);
  });

  it("un correo no distingue mayúsculas, como en la ruta", () => {
    expect(matchesConfirmation("Prueba@Gmail.com", "prueba@gmail.com")).toBe(true);
    expect(matchesConfirmation("prueba@gmail.co", "prueba@gmail.com")).toBe(false);
  });

  it("vacío nunca confirma", () => {
    expect(matchesConfirmation("", "")).toBe(false);
    expect(matchesConfirmation(" ", "cdr")).toBe(false);
  });
});
