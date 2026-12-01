import { describe, expect, it } from "vitest";
import {
  DEFAULT_FULFILLMENT,
  deliveryAddressSchema,
  fulfillmentInputSchema,
  parseFulfillment,
  shippingFeeCents,
} from "./fulfillment";

const input = (delivery: Record<string, unknown>, pickup = true) => ({
  locationId: "main",
  pickup: { enabled: pickup, note: "" },
  delivery: {
    enabled: true,
    coverageNote: "",
    costMode: "fixed",
    feeCents: 9900,
    freeOverCents: null,
    note: "",
    ...delivery,
  },
});

describe("entrega (Fase 18.4)", () => {
  it("costo del envío: fijo, gratis desde un monto o aparte", () => {
    const fixed = { costMode: "fixed" as const, feeCents: 9900, freeOverCents: null };
    expect(shippingFeeCents(fixed, 50000)).toBe(9900);
    const freeOver = { costMode: "free_over" as const, feeCents: 9900, freeOverCents: 150000 };
    expect(shippingFeeCents(freeOver, 149999)).toBe(9900);
    expect(shippingFeeCents(freeOver, 150000)).toBe(0);
    const separate = { costMode: "separate" as const, feeCents: 9900, freeOverCents: null };
    expect(shippingFeeCents(separate, 50000)).toBeNull();
  });

  it("valida lo que guarda la pestaña Entrega", () => {
    expect(fulfillmentInputSchema.safeParse(input({})).success).toBe(true);
    expect(fulfillmentInputSchema.safeParse(input({ feeCents: null })).success).toBe(false);
    expect(
      fulfillmentInputSchema.safeParse(input({ costMode: "free_over", freeOverCents: null }))
        .success,
    ).toBe(false);
    expect(
      fulfillmentInputSchema.safeParse(input({ costMode: "separate", feeCents: null })).success,
    ).toBe(true);
    expect(fulfillmentInputSchema.safeParse(input({ enabled: false }, false)).success).toBe(false);
    expect(fulfillmentInputSchema.safeParse(input({ feeCents: -1 })).success).toBe(false);
  });

  it("una tienda sin entrega guardada es sólo recoger", () => {
    expect(parseFulfillment(undefined)).toEqual(DEFAULT_FULFILLMENT);
    expect(DEFAULT_FULFILLMENT.pickup.enabled).toBe(true);
    expect(DEFAULT_FULFILLMENT.delivery.enabled).toBe(false);
    expect(parseFulfillment({ delivery: { enabled: "sí" } })).toEqual(DEFAULT_FULFILLMENT);
  });

  it("la dirección pide lo necesario para entregar", () => {
    const address = {
      recipient: "Lupita Pérez",
      phone: "81 1234 5678",
      street: "Av. Juárez 120",
      neighborhood: "Centro",
      postalCode: "64000",
      city: "Monterrey",
      state: "Nuevo León",
      references: "",
    };
    expect(deliveryAddressSchema.parse(address).references).toBeNull();
    expect(deliveryAddressSchema.safeParse({ ...address, postalCode: "640" }).success).toBe(false);
    expect(deliveryAddressSchema.safeParse({ ...address, street: "" }).success).toBe(false);
  });
});
