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
