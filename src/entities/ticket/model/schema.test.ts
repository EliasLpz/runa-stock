import { describe, expect, it } from "vitest";
import { ticketCancelPath, ticketDeliverPath } from "./schema";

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
