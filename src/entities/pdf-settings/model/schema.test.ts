import { describe, expect, it } from "vitest";
import {
  appendCondition,
  defaultTerms,
  parsePdfSettings,
  pdfConditionSchema,
  pdfContactLine,
  type PdfCondition,
} from "./schema";

const condition = (
  title: string,
  defaultOn: boolean,
  archivedAt: number | null = null,
  category: PdfCondition["category"] = "other",
) =>
  ({
    id: title,
    title,
    body: "texto",
    category,
    defaultOn,
    createdAt: 1,
    archivedAt,
  }) as PdfCondition;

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

  it("las 'siempre' salen en el orden de sus grupos", () => {
    expect(
      defaultTerms([
        condition("Garantía", true, null, "policies"),
        condition("Entrega", true, null, "delivery"),
        condition("Pago", true, null, "payment"),
      ]),
    ).toBe("Entrega: texto\nPago: texto\nGarantía: texto");
  });

  it("una condición de antes, sin grupo, cae en 'Otras'", () => {
    const parsed = pdfConditionSchema.parse({
      id: "c",
      title: "Pago",
      body: "texto",
      createdAt: 1,
    });
    expect(parsed.category).toBe("other");
    expect(pdfConditionSchema.parse({ ...parsed, category: "colores" }).category).toBe("other");
  });

  it("la línea de contacto junta lo que esté lleno", () => {
    expect(
      pdfContactLine({
        phone: "55 1234 5678",
        email: "ventas@negocio.com",
        address: null,
        website: "",
        taxId: "XAXX010101000",
      }),
    ).toBe("55 1234 5678 · ventas@negocio.com · RFC XAXX010101000");
    expect(
      pdfContactLine({ phone: null, email: null, address: null, website: null, taxId: null }),
    ).toBeNull();
  });

  it("agregar una condición no la repite", () => {
    const once = appendCondition("Nota libre", condition("Pago", true));
    expect(once).toBe("Nota libre\nPago: texto");
    expect(appendCondition(once, condition("Pago", true))).toBe(once);
    expect(appendCondition("", condition("Pago", true))).toBe("Pago: texto");
  });
});
