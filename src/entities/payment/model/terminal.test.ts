import { describe, expect, it } from "vitest";
import {
  pointChargeStatusFor,
  terminalLabel,
  terminalModeLabel,
  terminalPaymentMethod,
} from "./terminal";
import { isPointChargePending } from "@/entities/sale/model/schema";

describe("terminal Point Smart (Fase 21)", () => {
  it("nombre corto por los últimos dígitos de la serie", () => {
    expect(terminalLabel("NEWLAND_N950__N950NCB801293324")).toBe("Point Smart · …3324");
    expect(terminalLabel("OTRA__ABC12")).toBe("Terminal · …BC12");
    expect(terminalModeLabel("PDV")).toMatch(/Punto de venta/);
    expect(terminalModeLabel(null)).toBe("Sin configurar");
  });

  it("estado del cobro según la orden", () => {
    expect(pointChargeStatusFor({ status: "approved" })).toBe("approved");
    expect(pointChargeStatusFor({ status: "rejected" })).toBe("rejected");
    expect(pointChargeStatusFor({ status: "cancelled", providerStatus: "canceled" })).toBe(
      "cancelled",
    );
    expect(pointChargeStatusFor({ status: "cancelled", providerStatus: "expired" })).toBe(
      "expired",
    );
    expect(pointChargeStatusFor({ status: "pending", providerStatus: "at_terminal" })).toBe(
      "waiting",
    );
    expect(pointChargeStatusFor({ status: "pending", providerStatus: "action_required" })).toBe(
      "check_terminal",
    );
  });

  it("el abono es tarjeta salvo QR o saldo en la terminal", () => {
    expect(terminalPaymentMethod("credit_card")).toBe("card");
    expect(terminalPaymentMethod("debit_card")).toBe("card");
    expect(terminalPaymentMethod(null)).toBe("card");
    expect(terminalPaymentMethod("account_money")).toBe("online");
  });

  it("pendiente mientras espera y no vence", () => {
    expect(isPointChargePending({ status: "waiting", expiresAt: 10 }, 5)).toBe(true);
    expect(isPointChargePending({ status: "check_terminal", expiresAt: 10 }, 5)).toBe(true);
    expect(isPointChargePending({ status: "waiting", expiresAt: 10 }, 11)).toBe(false);
    expect(isPointChargePending({ status: "approved", expiresAt: 10 }, 5)).toBe(false);
    expect(isPointChargePending(null, 5)).toBe(false);
  });
});
