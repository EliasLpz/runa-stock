// @vitest-environment node
import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  currentTokenKey,
  decryptToken,
  encryptToken,
  getPaymentProvider,
} from "@/entities/payment/server";
import { errorReason, normalizeOrder } from "@/entities/payment/api/providers/mercadopago.server";
import { PaymentProviderError } from "@/entities/payment/model/provider";

/**
 * Fase 18 · adaptador de Mercado Pago (sin red: `fetch` simulado) y cifrado de tokens (D-18.3).
 * Lo que no se puede probar aquí (el canje real en sandbox) queda en la lista de Elias.
 */
const mp = getPaymentProvider("mercadopago")!;

beforeEach(() => {
  vi.stubEnv("MP_CLIENT_ID", "123456");
  vi.stubEnv("MP_CLIENT_SECRET", "shh");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("cifrado de tokens", () => {
  it("ida y vuelta; alterado o con otra llave no se lee", () => {
    vi.stubEnv("PAYMENTS_TOKEN_KEY", Buffer.alloc(32, 7).toString("base64"));
    const key = currentTokenKey()!;
    expect(key.version).toBe(1);
    const sealed = encryptToken("APP_USR-secreto", key);
    expect(sealed).not.toContain("secreto");
    expect(decryptToken(sealed, 1)).toBe("APP_USR-secreto");
    const [iv, tag, data] = sealed.split(".");
    expect(decryptToken(`${iv}.${tag}.${data!.slice(0, -2)}AA`, 1)).toBeNull();
    vi.stubEnv("PAYMENTS_TOKEN_KEY", Buffer.alloc(32, 8).toString("base64"));
    expect(decryptToken(sealed, 1)).toBeNull();
  });

  it("en producción sin llave no hay cifrado (no se conecta nada)", () => {
    vi.stubEnv("PAYMENTS_TOKEN_KEY", "");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("FIRESTORE_EMULATOR_HOST", "");
    expect(currentTokenKey()).toBeNull();
    vi.stubEnv("PAYMENTS_TOKEN_KEY", "corta");
    expect(currentTokenKey()).toBeNull();
  });
});

describe("OAuth", () => {
  it("la URL lleva PKCE S256, platform_id y el state", () => {
    const url = new URL(
      mp.authorizeUrl({ state: "nonce", codeChallenge: "challenge", redirectUri: "https://x/cb" }),
    );
    expect(url.origin).toBe("https://auth.mercadopago.com");
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: "123456",
      response_type: "code",
      platform_id: "mp",
      state: "nonce",
      redirect_uri: "https://x/cb",
      code_challenge: "challenge",
      code_challenge_method: "S256",
    });
  });

  it("sin credenciales, error legible de configuración", () => {
    vi.stubEnv("MP_CLIENT_SECRET", "");
    expect(() =>
      mp.authorizeUrl({ state: "n", codeChallenge: "c", redirectUri: "https://x/cb" }),
    ).toThrow(/no está configurado/);
  });

  it("canjea el código con el verificador y lee el correo de la cuenta", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/oauth/token")) {
        const body = JSON.parse(String(init?.body));
        expect(body).toMatchObject({ grant_type: "authorization_code", code_verifier: "v" });
        return json({
          access_token: "APP_USR-a",
          refresh_token: "TG-r",
          expires_in: 15_552_000,
          user_id: 999,
          live_mode: false,
        });
      }
      return json({ email: "tia@test.mx" });
    });
    vi.stubGlobal("fetch", fetchMock);
    const tokens = await mp.exchangeCode({
      code: "TG-c",
      codeVerifier: "v",
      redirectUri: "https://x/cb",
    });
    expect(tokens).toMatchObject({
      accessToken: "APP_USR-a",
      refreshToken: "TG-r",
      externalUserId: "999",
      externalLabel: "tia@test.mx",
      liveMode: false,
    });
  });

  it("Mercado Pago caído: el mensaje dice de quién es el problema", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json({ message: "invalid_grant" }, 400)),
    );
    await expect(
      mp.exchangeCode({ code: "x", codeVerifier: "v", redirectUri: "https://x/cb" }),
    ).rejects.toThrow(/Mercado Pago contestó con un error/);
  });
});

describe("pagos y webhook", () => {
  const tokens = {
    accessToken: "APP_USR-a",
    refreshToken: null,
    expiresAt: null,
    externalUserId: "999",
    externalLabel: null,
    liveMode: true,
  };

  it("normaliza la orden (centavos, reembolsado, cobrador, estados)", async () => {
    let path = "";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        path = url;
        return json({
          id: "ORD01JYH1Z1YJN4HZ8J3Q0RB3YP6D",
          status: "processed",
          status_detail: "partially_refunded",
          external_reference: "wid:intent",
          total_amount: "123.45",
          total_paid_amount: "123.45",
          user_id: "999",
          last_updated_date: "2026-12-01T10:00:00.000-06:00",
          transactions: {
            payments: [
              {
                id: "PAY01",
                amount: "123.45",
                paid_amount: "123.45",
                status: "processed",
                payment_method: { id: "visa", type: "credit_card" },
              },
            ],
            refunds: [
              { id: "REF01", amount: "20.00", status: "processed" },
              { id: "REF02", amount: "3.45", status: "processed" },
              { id: "REF03", amount: "50.00", status: "failed" },
            ],
          },
        });
      }),
    );
    expect(await mp.getPayment(tokens, "ORD01JYH1Z1YJN4HZ8J3Q0RB3YP6D")).toMatchObject({
      externalPaymentId: "ORD01JYH1Z1YJN4HZ8J3Q0RB3YP6D",
      externalReference: "wid:intent",
      collectorId: "999",
      amountCents: 12_345,
      refundedCents: 2_345,
      status: "approved",
      method: "credit_card",
    });
    expect(path).toBe("https://api.mercadopago.com/v1/orders/ORD01JYH1Z1YJN4HZ8J3Q0RB3YP6D");
  });

  it("estados de la orden: sin pago no hay dinero; reembolsada, contracargo y cancelada", () => {
    const base = { id: "ORD1", external_reference: "w:i", total_amount: "50.00", user_id: 1 };
    expect(normalizeOrder({ ...base, status: "created" }, "ORD1")).toMatchObject({
      status: "pending",
      amountCents: 5_000,
    });
    expect(normalizeOrder({ ...base, status: "action_required" }, "ORD1").status).toBe("pending");
    expect(
      normalizeOrder({ ...base, status: "refunded", total_paid_amount: "50.00" }, "ORD1").status,
    ).toBe("refunded");
    expect(normalizeOrder({ ...base, status: "charged_back" }, "ORD1").status).toBe("charged_back");
    expect(normalizeOrder({ ...base, status: "canceled" }, "ORD1").status).toBe("cancelled");
    expect(normalizeOrder({ ...base, status: "failed" }, "ORD1").status).toBe("rejected");
    expect(normalizeOrder({ ...base, status: "algo_nuevo" }, "ORD1").status).toBe("pending");
  });

  it("la orden es Checkout Pro sin comisión de plataforma, con idempotencia y sin OXXO", async () => {
    let sent: Record<string, unknown> = {};
    let headers: Record<string, string> = {};
    let path = "";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        path = url;
        sent = JSON.parse(String(init?.body));
        headers = init?.headers as Record<string, string>;
        return json({ id: "ORD01", status: "created", checkout_url: "https://mp/redirect" });
      }),
    );
    const expiresAt = Date.now() + 48 * 3_600_000;
    const result = await mp.createCheckout(tokens, {
      externalReference: "wid:intent",
      amountCents: 50_000,
      title: "Venta V-0001",
      notificationUrl: "https://stock.runaforge.app/api/payments/mercadopago/webhook?w=wid&l=main",
      backUrl: "https://stock.runaforge.app/cdr/pedido/t1",
      expiresAt,
      excludeDelayedMethods: true,
    });
    expect(result).toEqual({ checkoutId: "ORD01", url: "https://mp/redirect", expiresAt });
    expect(path).toBe("https://api.mercadopago.com/v1/orders");
    expect(headers["X-Idempotency-Key"]).toMatch(/^[0-9a-f-]{36}$/);
    expect(sent).not.toHaveProperty("marketplace_fee");
    expect(sent).toMatchObject({
      type: "online",
      processing_mode: "manual",
      total_amount: "500.00",
      external_reference: "wid:intent",
      expiration_time: "PT48H",
      items: [{ title: "Venta V-0001", quantity: 1, unit_price: "500.00" }],
      config: {
        online: {
          success_url: "https://stock.runaforge.app/cdr/pedido/t1",
          auto_return: "approved",
        },
        payment_method: { not_allowed_types: ["ticket", "atm"] },
      },
    });
  });

  it("un 400 de la API de Orders dice el código y guarda la respuesta para el registro", async () => {
    const body = {
      errors: [
        {
          code: "property_value",
          message: "property external_reference has an invalid value",
          details: ["external_reference must match the pattern"],
        },
      ],
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json(body, 400)),
    );
    const error = await mp
      .createCheckout(tokens, {
        externalReference: "wid_0123456789abcdef01234567",
        amountCents: 1_000,
        title: "Venta",
        notificationUrl: "https://x/webhook",
        backUrl: "https://x/back",
        expiresAt: Date.now() + 3_600_000,
        excludeDelayedMethods: false,
      })
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(PaymentProviderError);
    const failure = error as PaymentProviderError;
    expect(failure.message).toContain("property_value");
    expect(failure.message).toContain("external_reference must match the pattern");
    expect(failure.detail).toContain("HTTP 400 POST /v1/orders");
    expect(failure.detail).toContain('"code":"property_value"');
  });

  it("errorReason lee también el formato viejo y no inventa", () => {
    expect(errorReason({ message: "invalid_grant", cause: [{ code: 1, description: "x" }] })).toBe(
      "1: x",
    );
    expect(errorReason({ message: "invalid_grant" })).toBe("invalid_grant");
    expect(errorReason(null)).toBeNull();
    expect(errorReason("texto")).toBeNull();
  });

  it("sin enlace en la respuesta, error legible", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json({ id: "ORD01" })),
    );
    await expect(
      mp.createCheckout(tokens, {
        externalReference: "wid:intent",
        amountCents: 1_000,
        title: "Venta",
        notificationUrl: "https://x/webhook",
        backUrl: "https://x/back",
        expiresAt: Date.now() + 3_600_000,
        excludeDelayedMethods: true,
      }),
    ).rejects.toThrow(/no devolvió el enlace/);
  });

  it("lee el id del aviso de órdenes e ignora otros temas", () => {
    const url = new URL("https://x/webhook");
    expect(
      mp.parseWebhook(
        { action: "order.processed", type: "order", data: { id: "ORD01JYH1Z1YJN4HZ8J3Q0RB3YP6D" } },
        url,
      ),
    ).toEqual({ externalPaymentId: "ORD01JYH1Z1YJN4HZ8J3Q0RB3YP6D" });
    expect(mp.parseWebhook(null, new URL("https://x/webhook?data.id=ORD02&type=order"))).toEqual({
      externalPaymentId: "ORD02",
    });
    expect(mp.parseWebhook({ type: "payment", data: { id: "123" } }, url)).toBeNull();
    expect(mp.parseWebhook({ type: "order", data: { id: "../x" } }, url)).toBeNull();
  });

  it("valida x-signature con el secreto", async () => {
    const ts = "1700000000";
    // Los ids de orden van en minúsculas en el manifiesto.
    const manifest = `id:ord01abc;request-id:req-1;ts:${ts};`;
    const v1 = createHmac("sha256", "secreto").update(manifest).digest("hex");
    const request = (signature: string) =>
      new Request("https://x/webhook?data.id=ORD01ABC&type=order", {
        method: "POST",
        headers: { "x-signature": signature, "x-request-id": "req-1" },
      });
    expect(await mp.verifyWebhook(request(`ts=${ts},v1=${v1}`), "", "secreto")).toBe(true);
    expect(await mp.verifyWebhook(request(`ts=${ts},v1=${"0".repeat(64)}`), "", "secreto")).toBe(
      false,
    );
    expect(await mp.verifyWebhook(request(""), "", "secreto")).toBe(false);
    expect(await mp.verifyWebhook(request(""), "", undefined)).toBe(true);
  });
});
