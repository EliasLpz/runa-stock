import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import {
  PAYMENT_PROVIDER_LABELS,
  PaymentProviderError,
  type NormalizedPayment,
  type NormalizedPaymentStatus,
  type PaymentProvider,
  type ProviderTokens,
} from "../../model/provider";

/**
 * Adaptador de Mercado Pago (D-18.2, D-18.3): REST con `fetch`, sin SDK. OAuth con PKCE (S256) y
 * `offline_access` para que cada ubicación conecte **su** cuenta; el cobro es Checkout Pro con el
 * token de esa cuenta y sin `marketplace_fee` (comisión 0, D-P5). Nada fuera de este archivo sabe
 * de `preference_id`, `collector_id` ni de los estados propios de Mercado Pago.
 *
 * Variables (consola de App Hosting, nunca `apphosting.yaml`): `MP_CLIENT_ID` (texto),
 * `MP_CLIENT_SECRET` y `MP_WEBHOOK_SECRET` (secretos).
 */
const AUTH_URL = "https://auth.mercadopago.com/authorization";
const API = "https://api.mercadopago.com";
const TIMEOUT_MS = 10_000;

function credentials(): { clientId: string; clientSecret: string } {
  const clientId = process.env.MP_CLIENT_ID?.trim();
  const clientSecret = process.env.MP_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    throw new PaymentProviderError(
      "Mercado Pago no está configurado en el servidor (faltan MP_CLIENT_ID o MP_CLIENT_SECRET)",
      503,
    );
  }
  return { clientId, clientSecret };
}

export function isMercadoPagoConfigured(): boolean {
  return Boolean(process.env.MP_CLIENT_ID?.trim() && process.env.MP_CLIENT_SECRET?.trim());
}

/** Llamada a la API con plazo y errores legibles: el mensaje dice de quién es el problema. */
async function call<T>(
  path: string,
  init: { method?: string; token?: string; body?: unknown; action: string },
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API}${path}`, {
      method: init.method ?? "GET",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (error) {
    throw new PaymentProviderError(
      `Mercado Pago no respondió al ${init.action}. Intenta de nuevo en un momento.`,
      504,
      error instanceof Error ? error.message : String(error),
    );
  }
  const text = await response.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!response.ok) {
    const detail = (data as { message?: string; error?: string } | null) ?? null;
    const reason = detail?.message ?? detail?.error ?? `HTTP ${response.status}`;
    const status = response.status === 401 || response.status === 403 ? 401 : 502;
    throw new PaymentProviderError(
      status === 401
        ? `Mercado Pago rechazó la conexión al ${init.action}: vuelve a conectar la cuenta.`
        : `Mercado Pago contestó con un error al ${init.action} (${reason}).`,
      status,
      reason,
    );
  }
  return data as T;
}

type TokenResponse = {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  user_id?: number | string;
  live_mode?: boolean;
};

async function tokensFrom(data: TokenResponse, action: string): Promise<ProviderTokens> {
  if (!data.access_token || data.user_id === undefined) {
    throw new PaymentProviderError(`Mercado Pago no devolvió el token al ${action}.`, 502);
  }
  let externalLabel: string | null = null;
  try {
    const me = await call<{ email?: string; nickname?: string }>("/users/me", {
      token: data.access_token,
      action: "leer la cuenta",
    });
    externalLabel = me.email ?? me.nickname ?? null;
  } catch {
    // El correo es sólo para mostrar: sin él la cuenta queda conectada igual.
  }
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token ?? null,
    expiresAt: data.expires_in ? Date.now() + data.expires_in * 1000 : null,
    externalUserId: String(data.user_id),
    externalLabel,
    liveMode: data.live_mode !== false,
  };
}

const STATUS: Record<string, NormalizedPaymentStatus> = {
  approved: "approved",
  authorized: "approved",
  pending: "pending",
  in_process: "pending",
  in_mediation: "pending",
  rejected: "rejected",
  cancelled: "cancelled",
  refunded: "refunded",
  charged_back: "charged_back",
};

const toCents = (value: unknown) => Math.round(Number(value ?? 0) * 100);

type MpPayment = {
  id?: number | string;
  status?: string;
  external_reference?: string | null;
  transaction_amount?: number;
  transaction_amount_refunded?: number;
  collector_id?: number | string;
  payment_type_id?: string;
  date_approved?: string | null;
};

export const mercadoPagoProvider: PaymentProvider = {
  id: "mercadopago",
  label: PAYMENT_PROVIDER_LABELS.mercadopago,

  authorizeUrl({ state, codeChallenge, redirectUri }) {
    const url = new URL(AUTH_URL);
    url.searchParams.set("client_id", credentials().clientId);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("platform_id", "mp");
    url.searchParams.set("state", state);
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("code_challenge", codeChallenge);
    url.searchParams.set("code_challenge_method", "S256");
    return url.toString();
  },

  async exchangeCode({ code, codeVerifier, redirectUri }) {
    const { clientId, clientSecret } = credentials();
    const data = await call<TokenResponse>("/oauth/token", {
      method: "POST",
      action: "conectar la cuenta",
      body: {
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
        code_verifier: codeVerifier,
      },
    });
    return tokensFrom(data, "conectar la cuenta");
  },

  async refresh(tokens) {
    if (!tokens.refreshToken) {
      throw new PaymentProviderError("La conexión venció: vuelve a conectar la cuenta.", 401);
    }
    const { clientId, clientSecret } = credentials();
    const data = await call<TokenResponse>("/oauth/token", {
      method: "POST",
      action: "renovar la conexión",
      body: {
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: "refresh_token",
        refresh_token: tokens.refreshToken,
      },
    });
    const next = await tokensFrom(data, "renovar la conexión");
    // Si no rota el refresh, se conserva el anterior.
    return {
      ...next,
      refreshToken: next.refreshToken ?? tokens.refreshToken,
      externalLabel: next.externalLabel ?? tokens.externalLabel,
    };
  },

  async createCheckout(tokens, input) {
    const data = await call<{ id?: string; init_point?: string; sandbox_init_point?: string }>(
      "/checkout/preferences",
      {
        method: "POST",
        token: tokens.accessToken,
        action: "crear el cobro",
        body: {
          items: [
            {
              id: input.externalReference,
              title: input.title.slice(0, 250),
              quantity: 1,
              currency_id: "MXN",
              unit_price: input.amountCents / 100,
            },
          ],
          external_reference: input.externalReference,
          notification_url: input.notificationUrl,
          back_urls: { success: input.backUrl, pending: input.backUrl, failure: input.backUrl },
          auto_return: "approved",
          expires: true,
          expiration_date_to: new Date(input.expiresAt).toISOString(),
          ...(input.payerEmail ? { payer: { email: input.payerEmail } } : {}),
          ...(input.excludeDelayedMethods
            ? { payment_methods: { excluded_payment_types: [{ id: "ticket" }, { id: "atm" }] } }
            : {}),
        },
      },
    );
    const url = tokens.liveMode ? data.init_point : (data.sandbox_init_point ?? data.init_point);
    if (!data.id || !url) {
      throw new PaymentProviderError("Mercado Pago no devolvió el enlace de pago.", 502);
    }
    return { checkoutId: data.id, url, expiresAt: input.expiresAt };
  },

  async getPayment(tokens, externalPaymentId): Promise<NormalizedPayment> {
    const data = await call<MpPayment>(`/v1/payments/${encodeURIComponent(externalPaymentId)}`, {
      token: tokens.accessToken,
      action: "consultar el pago",
    });
    return {
      externalPaymentId: String(data.id ?? externalPaymentId),
      externalReference: data.external_reference ?? "",
      collectorId: String(data.collector_id ?? ""),
      amountCents: toCents(data.transaction_amount),
      refundedCents: toCents(data.transaction_amount_refunded),
      status: STATUS[data.status ?? ""] ?? "pending",
      method: data.payment_type_id ?? null,
      approvedAt: data.date_approved ? Date.parse(data.date_approved) : null,
    };
  },

  /**
   * `x-signature: ts=…,v1=…` con HMAC-SHA256 de `id:{data.id};request-id:{x-request-id};ts:{ts};`.
   * Sin secreto configurado no se valida (la seguridad real es consultar el pago, D-18.4).
   */
  async verifyWebhook(request, _rawBody, secret) {
    if (!secret) return true;
    const header = request.headers.get("x-signature") ?? "";
    const parts = Object.fromEntries(
      header.split(",").map((part) => {
        const [key, ...rest] = part.trim().split("=");
        return [key, rest.join("=")];
      }),
    ) as { ts?: string; v1?: string };
    if (!parts.ts || !parts.v1) return false;
    const url = new URL(request.url);
    const rawId = url.searchParams.get("data.id") ?? url.searchParams.get("id") ?? "";
    const dataId = /^[a-z0-9]+$/i.test(rawId) ? rawId.toLowerCase() : rawId;
    const requestId = request.headers.get("x-request-id");
    const manifest =
      `id:${dataId};` + (requestId ? `request-id:${requestId};` : "") + `ts:${parts.ts};`;
    const expected = createHmac("sha256", secret).update(manifest).digest("hex");
    const given = Buffer.from(parts.v1, "utf8");
    const wanted = Buffer.from(expected, "utf8");
    return given.length === wanted.length && timingSafeEqual(given, wanted);
  },

  parseWebhook(body, url) {
    const value = body as { type?: string; topic?: string; data?: { id?: unknown } } | null;
    const type = value?.type ?? value?.topic ?? url.searchParams.get("type");
    const topic = url.searchParams.get("topic");
    if ((type && type !== "payment") || (topic && topic !== "payment")) return null;
    const id = value?.data?.id ?? url.searchParams.get("data.id") ?? url.searchParams.get("id");
    if (typeof id !== "string" && typeof id !== "number") return null;
    const text = String(id);
    return /^\d{1,30}$/.test(text) ? { externalPaymentId: text } : null;
  },
};
