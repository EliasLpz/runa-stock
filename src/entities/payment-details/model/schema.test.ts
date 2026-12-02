import { describe, expect, it } from "vitest";
import { canEditPaymentDetails, canReadPaymentDetails } from "./access";
import {
  chargeBalanceCents,
  formatClabe,
  isValidClabe,
  maskDigits,
  onlinePayVisibility,
  parsePaymentDetails,
  paymentDetailsInputSchema,
  paymentVisibility,
  type PaymentDetails,
} from "./schema";
import { paymentShareText } from "./share";

const CLABE = "002010077777777771";

const form = (extra: Record<string, unknown> = {}) => ({
  enabled: true,
  holder: "Charly",
  bank: "BBVA",
  clabe: CLABE,
  cardNumber: "",
  payLinkUrl: "",
  instructions: "",
  ...extra,
});

const stored: PaymentDetails = {
  locationId: "main",
  enabled: true,
  holder: "Charly",
  bank: "BBVA",
  clabe: CLABE,
  cardNumber: null,
  payLinkUrl: null,
  instructions: null,
  updatedAt: 1,
  updatedByName: null,
};

describe("CLABE (D-17.5)", () => {
  it("acepta una válida, con espacios o guiones", () => {
    expect(isValidClabe(CLABE)).toBe(true);
    expect(isValidClabe("002 010 07777777777 1")).toBe(true);
    expect(isValidClabe("002-010-07777777777-1")).toBe(true);
    expect(isValidClabe("646180157000000004")).toBe(true);
  });

  it("rechaza verificador malo, longitud y letras", () => {
    expect(isValidClabe("002010077777777772")).toBe(false);
    expect(isValidClabe("00201007777777777")).toBe(false);
    expect(isValidClabe("0020100777777777710")).toBe(false);
    expect(isValidClabe("00201007777777777a")).toBe(false);
  });

  it("se agrupa para leerla y se enmascara", () => {
    expect(formatClabe(CLABE)).toBe("002 010 07777777777 1");
    expect(maskDigits(CLABE)).toBe("•••• 7771");
    expect(maskDigits(null)).toBeNull();
  });
});

describe("formulario de datos de pago", () => {
  it("normaliza y deja en null lo vacío", () => {
    const parsed = paymentDetailsInputSchema.parse(form({ clabe: "002 010 07777777777 1" }));
    expect(parsed).toMatchObject({ clabe: CLABE, cardNumber: null, payLinkUrl: null });
  });

  it("pide beneficiario y algún medio sólo si se muestra", () => {
    expect(paymentDetailsInputSchema.safeParse(form({ holder: "" })).success).toBe(false);
    expect(paymentDetailsInputSchema.safeParse(form({ clabe: "" })).success).toBe(false);
    expect(
      paymentDetailsInputSchema.safeParse(form({ clabe: "", payLinkUrl: "https://pago.mx/a" }))
        .success,
    ).toBe(true);
    expect(
      paymentDetailsInputSchema.safeParse(form({ enabled: false, holder: "", clabe: "" })).success,
    ).toBe(true);
  });

  it("link sólo https, tarjeta de 15 a 19 dígitos e instrucciones de 300", () => {
    expect(paymentDetailsInputSchema.safeParse(form({ payLinkUrl: "http://x.mx" })).success).toBe(
      false,
    );
    expect(
      paymentDetailsInputSchema.safeParse(form({ cardNumber: "4152 3138 0000 0005" })).success,
    ).toBe(true);
    expect(paymentDetailsInputSchema.safeParse(form({ cardNumber: "4152" })).success).toBe(false);
    expect(
      paymentDetailsInputSchema.safeParse(form({ instructions: "x".repeat(301) })).success,
    ).toBe(false);
  });

  it("lee lo guardado con defaults", () => {
    expect(parsePaymentDetails("tia", { enabled: true, clabe: CLABE })).toMatchObject({
      locationId: "tia",
      holder: null,
      payLinkUrl: null,
    });
    expect(parsePaymentDetails("tia", undefined)).toBeNull();
  });
});

describe("quién los toca (D-17.2, D-17.3)", () => {
  it("en un punto sólo su admin, nunca el dueño", () => {
    expect(canEditPaymentDetails({ locationId: "tia", isOwner: false, role: "admin" })).toBe(true);
    expect(canEditPaymentDetails({ locationId: "tia", isOwner: true, role: "admin" })).toBe(false);
    expect(canEditPaymentDetails({ locationId: "tia", isOwner: false, role: "ventas" })).toBe(
      false,
    );
    expect(canReadPaymentDetails({ locationId: "tia", isOwner: false, role: "ventas" })).toBe(true);
    expect(canReadPaymentDetails({ locationId: "tia", isOwner: true, role: "admin" })).toBe(false);
  });

  it("en la principal, su admin (el dueño lo es)", () => {
    expect(canEditPaymentDetails({ locationId: "main", isOwner: true, role: "admin" })).toBe(true);
    expect(canEditPaymentDetails({ locationId: "main", isOwner: false, role: "ventas" })).toBe(
      false,
    );
    expect(canReadPaymentDetails({ locationId: "main", isOwner: false, role: "operaciones" })).toBe(
      false,
    );
  });
});

describe("seguimiento (D-17.4)", () => {
  const sale = (paidCents: number, status: "completed" | "cancelled" = "completed") =>
    ({ kind: "sale", status, totalCents: 30000, paidCents }) as const;
  const base = {
    flagEnabled: true,
    workspaceActive: true,
    ticketCancelled: false,
    details: stored,
    charge: sale(10000),
  };

  it("con saldo muestra los datos y el saldo", () => {
    expect(paymentVisibility(base)).toMatchObject({ show: "details", balanceCents: 20000 });
  });

  it("saldo 0 dice pagado", () => {
    expect(paymentVisibility({ ...base, charge: sale(30000) })).toEqual({
      show: "paid",
      totalCents: 30000,
    });
  });

  it("nada sin bandera, bodega inactiva, ticket cancelado, venta cancelada o sin datos", () => {
    expect(paymentVisibility({ ...base, flagEnabled: false }).show).toBe("none");
    expect(paymentVisibility({ ...base, workspaceActive: false }).show).toBe("none");
    expect(paymentVisibility({ ...base, ticketCancelled: true }).show).toBe("none");
    expect(paymentVisibility({ ...base, charge: sale(0, "cancelled") }).show).toBe("none");
    expect(paymentVisibility({ ...base, charge: null }).show).toBe("none");
    expect(paymentVisibility({ ...base, details: null }).show).toBe("none");
    expect(paymentVisibility({ ...base, details: { ...stored, enabled: false } }).show).toBe(
      "none",
    );
  });

  it("una cotización cuenta enviada o aprobada, no en borrador ni rechazada", () => {
    const quotation = (status: "draft" | "sent" | "approved" | "rejected") =>
      ({ kind: "quotation", status, totalCents: 5000, paidCents: 1000 }) as const;
    expect(chargeBalanceCents(quotation("sent"))).toBe(4000);
    expect(chargeBalanceCents(quotation("approved"))).toBe(4000);
    expect(chargeBalanceCents(quotation("draft"))).toBeNull();
    expect(chargeBalanceCents(quotation("rejected"))).toBeNull();
  });
});

describe("compartir datos de pago (D-17.6)", () => {
  it("lleva folio, saldo, datos, concepto y enlace", () => {
    const text = paymentShareText({
      storeTitle: "Charly Celulares",
      ticketCode: "T-ABC123",
      balanceCents: 20000,
      details: { ...stored, payLinkUrl: "https://pago.mx/a", instructions: "Manda comprobante" },
      trackingUrl: "https://stock.cdr-store.mx/cdr/pedido/abc",
    });
    expect(text).toContain("T-ABC123");
    expect(text).toContain("$200.00");
    expect(text).toContain("CLABE: 002 010 07777777777 1");
    expect(text).toContain("Concepto: T-ABC123");
    expect(text).toContain("https://pago.mx/a");
    expect(text).toContain("https://stock.cdr-store.mx/cdr/pedido/abc");
  });
});

describe("onlinePayVisibility (Fase 18)", () => {
  const checkout = {
    provider: "mercadopago",
    url: "https://mp.example/x",
    amountCents: 50_000,
    expiresAt: 2_000,
  };
  const base = {
    flagEnabled: true,
    workspaceActive: true,
    ticketCancelled: false,
    now: 1_000,
    charge: {
      kind: "sale" as const,
      status: "completed" as const,
      totalCents: 80_000,
      paidCents: 30_000,
      checkout,
    },
  };

  it("muestra el enlace vigente por el saldo", () => {
    expect(onlinePayVisibility(base)).toEqual(checkout);
  });

  it("no lo muestra vencido, sin bandera, cancelado ni con la bodega suspendida", () => {
    expect(onlinePayVisibility({ ...base, now: 2_000 })).toBeNull();
    expect(onlinePayVisibility({ ...base, flagEnabled: false })).toBeNull();
    expect(onlinePayVisibility({ ...base, ticketCancelled: true })).toBeNull();
    expect(onlinePayVisibility({ ...base, workspaceActive: false })).toBeNull();
  });

  it("no lo muestra pagado, por más del saldo ni en una venta cancelada", () => {
    expect(
      onlinePayVisibility({ ...base, charge: { ...base.charge, paidCents: 80_000 } }),
    ).toBeNull();
    expect(
      onlinePayVisibility({ ...base, charge: { ...base.charge, paidCents: 40_000 } }),
    ).toBeNull();
    expect(
      onlinePayVisibility({ ...base, charge: { ...base.charge, status: "cancelled" } }),
    ).toBeNull();
  });
});
