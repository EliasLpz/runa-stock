import { describe, expect, it } from "vitest";
import type { Sale } from "@/entities/sale";
import { saleNoteText, saleWhatsAppHref } from "./note";

const sale = {
  id: "s1",
  folio: "V-0003",
  customerPhone: "55 1234 5678",
  lines: [
    { lineId: "a", productName: "Cable", qty: 2, unitPriceCents: 35000, serials: [] },
    { lineId: "b", productName: "Laptop", qty: 1, unitPriceCents: 900000, serials: ["5CD1"] },
  ],
  extraLines: [],
  discountCents: 0,
  totalCents: 970000,
  paidCents: 500000,
} as unknown as Sale;

describe("nota por WhatsApp", () => {
  it("lleva líneas, total y saldo", () => {
    const text = saleNoteText(sale, "Bodega Norte");
    expect(text).toContain("Nota V-0003 · Bodega Norte");
    expect(text).toContain("1 × Laptop (5CD1)");
    expect(text).toContain("Por pagar");
  });

  it("abre el chat del cliente", () => {
    expect(saleWhatsAppHref(sale, "Bodega Norte")).toMatch(
      /^https:\/\/wa\.me\/525512345678\?text=/,
    );
    expect(saleWhatsAppHref({ ...sale, customerPhone: null }, "Bodega Norte")).toMatch(
      /^https:\/\/wa\.me\/\?text=/,
    );
  });
});

describe("nota con el texto de la ubicación (Fase 20)", () => {
  it("lleva el enlace al documento y sin enlace quita ese renglón", () => {
    const withLink = saleNoteText(sale, "Bodega Norte", { link: "https://x.mx/cdr/doc/abc" });
    expect(withLink).toContain("Aquí la ves y la descargas: https://x.mx/cdr/doc/abc");
    expect(saleNoteText(sale, "Bodega Norte")).not.toContain("Aquí la ves");
  });

  it("usa el texto propio con sus variables", () => {
    const text = saleNoteText({ ...sale, customerName: "Lupita" } as Sale, "Bodega Norte", {
      template: "Hola {nombre}, tu nota {folio}: {enlace}",
      link: "https://x.mx/d",
    });
    expect(text).toBe("Hola Lupita, tu nota V-0003: https://x.mx/d");
  });
});
