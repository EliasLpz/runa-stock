// @vitest-environment node
import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  currentTokenKey,
  decryptToken,
  encryptToken,
  getPaymentProvider,
} from "@/entities/payment/server";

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

  it("normaliza el pago (centavos, reembolsado, estados)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        json({
          id: 555,
          status: "approved",
          external_reference: "wid:intent",
          transaction_amount: 123.45,
          transaction_amount_refunded: 23.45,
          collector_id: 999,
          payment_type_id: "credit_card",
          date_approved: "2026-12-01T10:00:00.000-06:00",
        }),
      ),
    );
    expect(await mp.getPayment(tokens, "555")).toMatchObject({
      externalPaymentId: "555",
      externalReference: "wid:intent",
      collectorId: "999",
      amountCents: 12_345,
      refundedCents: 2_345,
      status: "approved",
    });
  });

  it("la preferencia no lleva comisión de plataforma y usa la referencia", async () => {
    let sent: Record<string, unknown> = {};
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        sent = JSON.parse(String(init?.body));
        return json({ id: "pref-1", init_point: "https://mp/pay" });
      }),
    );
    const result = await mp.createCheckout(tokens, {
      externalReference: "wid:intent",
      amountCents: 50_000,
      title: "Venta V-0001",
      notificationUrl: "https://stock.runaforge.app/api/payments/mercadopago/webhook?w=wid&l=main",
      backUrl: "https://stock.runaforge.app/cdr/pedido/t1",
      expiresAt: Date.parse("2026-12-03T00:00:00Z"),
      excludeDelayedMethods: true,
    });
    expect(result).toEqual({
      checkoutId: "pref-1",
      url: "https://mp/pay",
      expiresAt: Date.parse("2026-12-03T00:00:00Z"),
    });
    expect(sent).not.toHaveProperty("marketplace_fee");
    expect(sent).toMatchObject({ external_reference: "wid:intent", expires: true });
    expect((sent.items as Array<{ unit_price: number }>)[0]!.unit_price).toBe(500);
  });

  it("lee el id del aviso (nuevo y viejo) e ignora otros temas", () => {
    const url = new URL("https://x/webhook?w=a&l=b");
    expect(mp.parseWebhook({ type: "payment", data: { id: "123" } }, url)).toEqual({
      externalPaymentId: "123",
    });
    expect(mp.parseWebhook(null, new URL("https://x/webhook?topic=payment&id=456"))).toEqual({
      externalPaymentId: "456",
    });
    expect(mp.parseWebhook({ type: "merchant_order", data: { id: "1" } }, url)).toBeNull();
    expect(mp.parseWebhook({ type: "payment", data: { id: "../x" } }, url)).toBeNull();
  });

  it("valida x-signature con el secreto", async () => {
    const ts = "1700000000";
    const manifest = `id:123;request-id:req-1;ts:${ts};`;
    const v1 = createHmac("sha256", "secreto").update(manifest).digest("hex");
    const request = (signature: string) =>
      new Request("https://x/webhook?data.id=123&type=payment", {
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
