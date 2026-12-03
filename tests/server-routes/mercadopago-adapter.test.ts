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

describe("terminal Point Smart (Fase 21)", () => {
  const tokens = {
    accessToken: "APP_USR-a",
    refreshToken: null,
    expiresAt: null,
    externalUserId: "999",
    externalLabel: null,
    liveMode: true,
  };

  it("lista las terminales de la cuenta con su modo, sucursal y caja", async () => {
    let path = "";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        path = url;
        return json({
          data: {
            terminals: [
              {
                id: "NEWLAND_N950__N950NCB801293324",
                pos_id: 47792476,
                store_id: "47792478",
                external_pos_id: "SUC1POS1",
                operating_mode: "STANDALONE",
              },
              { pos_id: 1 },
            ],
          },
          paging: { total: 1, offset: 0, limit: 50 },
        });
      }),
    );
    expect(await mp.listTerminals!(tokens)).toEqual([
      {
        id: "NEWLAND_N950__N950NCB801293324",
        operatingMode: "STANDALONE",
        storeId: "47792478",
        posId: "47792476",
      },
    ]);
    expect(path).toBe("https://api.mercadopago.com/terminals/v1/list?limit=50&offset=0");
  });

  it("activa el modo punto de venta; sin sucursal y caja lo dice claro", async () => {
    let sent: unknown = null;
    let method = "";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        sent = JSON.parse(String(init?.body));
        method = String(init?.method);
        return json({ terminals: [{ id: "T1", operating_mode: "PDV" }] });
      }),
    );
    await mp.activateTerminal!(tokens, "T1");
    expect(method).toBe("PATCH");
    expect(sent).toEqual({ terminals: [{ id: "T1", operating_mode: "PDV" }] });

    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        json({ errors: [{ code: "store_pos_not_found", message: "not found" }] }, 403),
      ),
    );
    await expect(mp.activateTerminal!(tokens, "T1")).rejects.toThrow(/sucursal y caja/);
  });

  it("manda el cobro como orden point con idempotencia y referencia", async () => {
    let sent: Record<string, unknown> = {};
    let headers: Record<string, string> = {};
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        sent = JSON.parse(String(init?.body));
        headers = init?.headers as Record<string, string>;
        return json({ id: "ORD02", status: "created" });
      }),
    );
    const result = await mp.createTerminalCharge!(tokens, {
      terminalId: "NEWLAND_N950__X",
      externalReference: "wid_abc",
      amountCents: 12_050,
      description: "Venta V-0002 · Charly",
      idempotencyKey: "abc",
    });
    expect(result).toEqual({ orderId: "ORD02", providerStatus: "created" });
    expect(headers["X-Idempotency-Key"]).toBe("abc");
    expect(sent).toEqual({
      type: "point",
      external_reference: "wid_abc",
      description: "Venta V-0002 · Charly",
      transactions: { payments: [{ amount: "120.50" }] },
      config: { point: { terminal_id: "NEWLAND_N950__X" } },
    });
  });

  it("terminal ocupada o ajena: mensajes para la persona", async () => {
    const input = {
      terminalId: "T",
      externalReference: "w_i",
      amountCents: 1_000,
      description: "x",
      idempotencyKey: "i",
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json({ errors: [{ code: "already_queued_order_for_terminal" }] }, 409)),
    );
    await expect(mp.createTerminalCharge!(tokens, input)).rejects.toThrow(/cobro en espera/);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json({ errors: [{ code: "forbidden_checking_terminal_owner" }] }, 403)),
    );
    await expect(mp.createTerminalCharge!(tokens, input)).rejects.toMatchObject({
      status: 409,
      message: expect.stringMatching(/no es de la cuenta/),
    });
  });

  it("cancela también lo que ya está en la terminal", async () => {
    let path = "";
    let headers: Record<string, string> = {};
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        path = url;
        headers = init?.headers as Record<string, string>;
        return json({ id: "ORD02", status: "at_terminal" }, 202);
      }),
    );
    expect(await mp.cancelTerminalCharge!(tokens, "ORD02")).toBe("at_terminal");
    expect(path).toBe("https://api.mercadopago.com/v1/orders/ORD02/cancel");
    expect(headers["x-allow-cancelable-status"]).toBe("at_terminal");
  });

  it("la orden de terminal dice su estado y, sin user_id, es de la cuenta que la leyó", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        json({
          id: "ORD03",
          type: "point",
          status: "action_required",
          external_reference: "w_i",
          transactions: { payments: [{ id: "PAY1", amount: "80.00", status: "action_required" }] },
        }),
      ),
    );
    expect(await mp.getPayment(tokens, "ORD03")).toMatchObject({
      status: "pending",
      providerStatus: "action_required",
      collectorId: "999",
      amountCents: 8_000,
    });
  });
});

describe("reembolso (Fase 22)", () => {
  const tokens = {
    accessToken: "APP_USR-a",
    refreshToken: null,
    expiresAt: null,
    externalUserId: "999",
    externalLabel: null,
    liveMode: true,
  };
  const order = {
    id: "ORD9",
    status: "processed",
    external_reference: "w_i",
    total_paid_amount: "300.00",
    user_id: "999",
    transactions: {
      payments: [{ id: "PAY9", amount: "300.00", paid_amount: "300.00", status: "processed" }],
      refunds: [{ id: "REF1", transaction_id: "PAY9", amount: "50.00", status: "processed" }],
    },
  };

  it("parcial: va con el id del pago, idempotente, y regresa la orden consultada", async () => {
    const calls: Array<{ url: string; method: string; body: unknown; key?: string }> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        const headers = init?.headers as Record<string, string>;
        calls.push({
          url,
          method: String(init?.method),
          body: init?.body ? JSON.parse(String(init.body)) : undefined,
          key: headers["X-Idempotency-Key"],
        });
        return json(order, url.endsWith("/refund") ? 201 : 200);
      }),
    );
    const payment = await mp.refundPayment!(tokens, "ORD9", {
      amountCents: 5_000,
      refundedCents: 0,
      idempotencyKey: "k1",
    });
    expect(calls.map((call) => `${call.method} ${call.url}`)).toEqual([
      "GET https://api.mercadopago.com/v1/orders/ORD9",
      "POST https://api.mercadopago.com/v1/orders/ORD9/refund",
      "GET https://api.mercadopago.com/v1/orders/ORD9",
    ]);
    expect(calls[1]).toMatchObject({
      key: "k1",
      body: { transactions: [{ id: "PAY9", amount: "50.00" }] },
    });
    expect(payment).toMatchObject({ refundedCents: 5_000, amountCents: 30_000 });
  });

  it("total: cuerpo vacío; errores con su causa", async () => {
    let refundBody: unknown = "sin llamar";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url.endsWith("/refund")) refundBody = init?.body;
        return json(order);
      }),
    );
    await mp.refundPayment!(tokens, "ORD9", {
      amountCents: null,
      refundedCents: 0,
      idempotencyKey: "k2",
    });
    expect(refundBody).toBeUndefined();

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json({ errors: [{ code: "cannot_refund_order" }] }, 409)),
    );
    await expect(
      mp.refundPayment!(tokens, "ORD9", {
        amountCents: null,
        refundedCents: 0,
        idempotencyKey: "k",
      }),
    ).rejects.toThrow(/no deja reembolsar/);
  });
});

describe("reporte de liberaciones (Fase 22)", () => {
  const tokens = {
    accessToken: "APP_USR-a",
    refreshToken: null,
    expiresAt: null,
    externalUserId: "999",
    externalLabel: null,
    liveMode: true,
  };
  const range = {
    beginDate: Date.UTC(2026, 10, 3, 6, 0, 0),
    endDate: Date.UTC(2026, 11, 3, 5, 59, 59),
  };

  function recorder(config: unknown) {
    const calls: Array<{ url: string; method: string; body: unknown }> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        const method = String(init?.method ?? "GET");
        calls.push({ url, method, body: init?.body ? JSON.parse(String(init.body)) : undefined });
        if (url.endsWith("/config") && method === "GET") {
          return config === null ? json({ message: "not found" }, 404) : json(config);
        }
        if (url.endsWith("/release_report")) return json({ id: 77 }, 202);
        return json({});
      }),
    );
    return calls;
  }

  it("sin configuración, Runa la crea con sus columnas y pide el periodo", async () => {
    const calls = recorder(null);
    expect(await mp.requestReleaseReport!(tokens, range)).toEqual({ taskId: "77" });
    expect(calls.map((call) => `${call.method} ${call.url.split(".com")[1]}`)).toEqual([
      "GET /v1/account/release_report/config",
      "POST /v1/account/release_report/config",
      "POST /v1/account/release_report",
    ]);
    const config = calls[1]!.body as { columns: Array<{ key: string }>; separator: string };
    expect(config.separator).toBe(";");
    expect(config.columns.map((column) => column.key)).toContain("EXTERNAL_REFERENCE");
    expect(calls[2]!.body).toEqual({
      begin_date: "2026-11-03T06:00:00Z",
      end_date: "2026-12-03T05:59:59Z",
    });
  });

  it("con configuración, sólo agrega las columnas que faltan (no quita las suyas)", async () => {
    const calls = recorder({ columns: [{ key: "DATE" }, { key: "MI_COLUMNA" }], separator: "," });
    await mp.requestReleaseReport!(tokens, range);
    const put = calls.find((call) => call.method === "PUT")!;
    const keys = (put.body as { columns: Array<{ key: string }> }).columns.map((c) => c.key);
    expect(keys.slice(0, 2)).toEqual(["DATE", "MI_COLUMNA"]);
    expect(keys).toContain("NET_CREDIT_AMOUNT");
    expect(keys.filter((key) => key === "DATE")).toHaveLength(1);
  });

  it("revisa la tarea y baja el CSV tal cual", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("/task/1")) return json({ status: "processing", file_name: null });
        if (url.includes("/task/2")) return json({ status: "processed", file_name: "r.csv" });
        if (url.includes("/task/3")) return json({ status: "error" });
        return new Response("DATE;SOURCE_ID\n", { status: 200 });
      }),
    );
    expect(await mp.getReleaseReportTask!(tokens, "1")).toEqual({ fileName: null, failed: false });
    expect(await mp.getReleaseReportTask!(tokens, "2")).toEqual({
      fileName: "r.csv",
      failed: false,
    });
    expect(await mp.getReleaseReportTask!(tokens, "3")).toMatchObject({ failed: true });
    expect(await mp.downloadReleaseReport!(tokens, "r.csv")).toBe("DATE;SOURCE_ID\n");
  });
});
