// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  encodeFakePayment,
  FAKE_COLLECTOR_ID,
  getPaymentProvider,
} from "@/entities/payment/server";

/** Fase 18 · proveedor simulado (D-18.6): misma interfaz, sin internet, nunca en producción. */
afterEach(() => vi.unstubAllEnvs());

describe("proveedor simulado", () => {
  it("existe fuera de producción y con emuladores; en producción no", () => {
    expect(getPaymentProvider("fake")?.id).toBe("fake");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("FIRESTORE_EMULATOR_HOST", "");
    expect(getPaymentProvider("fake")).toBeNull();
    vi.stubEnv("FIRESTORE_EMULATOR_HOST", "127.0.0.1:8080");
    expect(getPaymentProvider("fake")?.id).toBe("fake");
    expect(getPaymentProvider("stripe")).toBeNull();
  });

  it("conecta regresando al callback y canjea el código", async () => {
    const provider = getPaymentProvider("fake")!;
    const url = new URL(
      provider.authorizeUrl({
        state: "abcdef123456",
        codeChallenge: "x",
        redirectUri: "http://localhost/api/payments/fake/callback",
      }),
    );
    expect(url.pathname).toBe("/api/payments/fake/callback");
    expect(url.searchParams.get("state")).toBe("abcdef123456");
    const tokens = await provider.exchangeCode({
      code: url.searchParams.get("code")!,
      codeVerifier: "v",
      redirectUri: "",
    });
    expect(tokens).toMatchObject({ externalUserId: FAKE_COLLECTOR_ID, liveMode: false });
    await expect(
      provider.exchangeCode({ code: "otro", codeVerifier: "v", redirectUri: "" }),
    ).rejects.toThrow();
  });

  it("el pago se lee de su id; un reembolso conserva el id del pago", async () => {
    const provider = getPaymentProvider("fake")!;
    const data = {
      ref: "w:i",
      amountCents: 500,
      status: "approved" as const,
      refundedCents: 0,
      n: 1,
    };
    const id = encodeFakePayment(data);
    const tokens = await provider.refresh({
      accessToken: "",
      refreshToken: null,
      expiresAt: null,
      externalUserId: "",
      externalLabel: null,
      liveMode: false,
    });
    const paid = await provider.getPayment(tokens, id);
    expect(paid).toMatchObject({ externalPaymentId: id, amountCents: 500, status: "approved" });
    const refunded = await provider.getPayment(
      tokens,
      encodeFakePayment({ ...data, status: "refunded", refundedCents: 500 }),
    );
    expect(refunded.externalPaymentId).toBe(id);
    await expect(provider.getPayment(tokens, "nada")).rejects.toThrow();
  });
});
