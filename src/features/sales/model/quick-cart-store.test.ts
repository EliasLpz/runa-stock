import { beforeEach, describe, expect, it } from "vitest";
import type { CartLine } from "./cart";
import { useQuickCartStore } from "./quick-cart-store";

const line = { key: "cable|good", productId: "cable", qty: "1", price: "350.00" } as CartLine;

describe("carrito de la venta rápida", () => {
  beforeEach(() => {
    useQuickCartStore.setState({ owner: null, lines: [], customerId: null, touchedAt: 0 });
  });

  it("se llena por ubicación y empieza de cero al cambiar de ubicación", () => {
    const { update } = useQuickCartStore.getState();
    update("uid|wid|main", () => ({ lines: [line], customerId: "c1" }));
    expect(useQuickCartStore.getState()).toMatchObject({ owner: "uid|wid|main", customerId: "c1" });
    update("uid|wid|plaza", (current) => ({ lines: [...current.lines] }));
    expect(useQuickCartStore.getState()).toMatchObject({
      owner: "uid|wid|plaza",
      lines: [],
      customerId: null,
    });
  });

  it("vaciar quita las líneas y el cliente", () => {
    const { update, clear } = useQuickCartStore.getState();
    update("uid|wid|main", () => ({ lines: [line], customerId: "c1" }));
    clear();
    expect(useQuickCartStore.getState()).toMatchObject({ lines: [], customerId: null });
  });
});
