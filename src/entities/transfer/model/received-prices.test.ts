import { describe, expect, it } from "vitest";
import { lastReceivedPrices, receivedPriceFor, type TransferLine } from "./schema";

const line = (productId: string, condition: TransferLine["condition"], cents: number) =>
  ({ productId, condition, branchPriceCents: cents }) as TransferLine;

describe("lo que pagó el punto por condición", () => {
  const prices = lastReceivedPrices([
    { status: "received", sentAt: 1, createdAt: 1, lines: [line("cable", "good", 7000)] },
    {
      status: "received",
      sentAt: 2,
      createdAt: 2,
      lines: [line("cable", "detail", 4000), line("funda", "good", 8000)],
    },
    { status: "sent", sentAt: 3, createdAt: 3, lines: [line("cable", "good", 1)] },
  ]);

  it("separa la buena de la de detalle", () => {
    expect(receivedPriceFor(prices, "cable", "good")).toBe(7000);
    expect(receivedPriceFor(prices, "cable", "detail")).toBe(4000);
  });

  it("lo que nunca llegó así cae a lo último que llegó del producto", () => {
    expect(receivedPriceFor(prices, "cable", "parts")).toBe(4000);
    expect(receivedPriceFor(prices, "funda")).toBe(8000);
    expect(receivedPriceFor(prices, "mica", "good")).toBeNull();
  });
});
