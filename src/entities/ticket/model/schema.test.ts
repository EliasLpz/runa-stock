import { describe, expect, it } from "vitest";
import { ticketCancelPath, ticketDeliverPath, ticketInputSchema } from "./schema";

describe("un solo camino por ticket", () => {
  it("se entrega con su venta, aprobando su cotización o vendiéndolo ahí", () => {
    expect(ticketDeliverPath({ saleId: "s1", quotationId: "q1" })).toBe("close");
    expect(ticketDeliverPath({ saleId: null, quotationId: "q1" })).toBe("approve");
    expect(ticketDeliverPath({})).toBe("sell");
  });

  it("con venta no se cancela; con cotización, por el servidor", () => {
    expect(ticketCancelPath({ saleId: "s1" })).toBe("blocked");
    expect(ticketCancelPath({ saleId: null, quotationId: "q1" })).toBe("server");
    expect(ticketCancelPath({ saleId: null, quotationId: null })).toBe("direct");
  });
});

describe("correo opcional del pedido (fase 2)", () => {
  const base = { customerName: "Lupita", customerPhone: "5512345678", note: "" };

  it("vacío o ausente queda en null", () => {
    expect(ticketInputSchema.parse({ ...base, customerEmail: "  " }).customerEmail).toBeNull();
    expect(ticketInputSchema.parse(base).customerEmail).toBeNull();
  });

  it("se guarda en minúsculas y rechaza lo que no es correo", () => {
    expect(
      ticketInputSchema.parse({ ...base, customerEmail: " Lupita@Correo.MX " }).customerEmail,
    ).toBe("lupita@correo.mx");
    expect(ticketInputSchema.safeParse({ ...base, customerEmail: "no-es" }).success).toBe(false);
  });
});
