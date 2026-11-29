import { describe, expect, it } from "vitest";
import { appendCondition, defaultTerms, parsePdfSettings, type PdfCondition } from "./schema";

const condition = (title: string, defaultOn: boolean, archivedAt: number | null = null) =>
  ({ id: title, title, body: "texto", defaultOn, createdAt: 1, archivedAt }) as PdfCondition;

describe("documentos PDF", () => {
  it("sin configurar, valores de siempre", () => {
    expect(parsePdfSettings(undefined)).toMatchObject({ validDays: 15, showLogo: true });
    expect(parsePdfSettings({ validDays: 900 }).validDays).toBe(15);
  });

  it("las condiciones 'siempre' arman el texto inicial; archivadas no", () => {
    expect(
      defaultTerms([
        condition("Pago", true),
        condition("Envío", false),
        condition("Viejo", true, 5),
      ]),
    ).toBe("Pago: texto");
  });

  it("agregar una condición no la repite", () => {
    const once = appendCondition("Nota libre", condition("Pago", true));
    expect(once).toBe("Nota libre\nPago: texto");
    expect(appendCondition(once, condition("Pago", true))).toBe(once);
    expect(appendCondition("", condition("Pago", true))).toBe("Pago: texto");
  });
});
