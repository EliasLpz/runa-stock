import "server-only";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { RELEASE_REPORT_COLUMNS } from "../../model/settlement";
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
 * `offline_access` para que cada ubicación conecte **su** cuenta; el cobro es Checkout Pro con la
 * **API de Orders** (`/v1/orders`; la de Preferences va de salida, Elias 1-dic-2026), con el token
 * de esa cuenta y sin `marketplace_fee` (comisión 0, D-P5). Una orden por intento: su id es el
 * "pago" que ve el resto del sistema. Nada fuera de este archivo sabe de órdenes, transacciones ni
 * de los estados propios de Mercado Pago.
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
  init: {
    method?: string;
    token?: string;
    body?: unknown;
    action: string;
    idempotencyKey?: string;
    headers?: Record<string, string>;
    /** Regresa el texto tal cual (un CSV), sin leerlo como JSON. */
    raw?: boolean;
  },
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API}${path}`, {
      method: init.method ?? "GET",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
        ...(init.idempotencyKey ? { "X-Idempotency-Key": init.idempotencyKey } : {}),
        ...init.headers,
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
  if (init.raw && response.ok) return text as T;
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!response.ok) {
    const reason = errorReason(data) ?? `HTTP ${response.status}`;
    const status = response.status === 401 || response.status === 403 ? 401 : 502;
    throw new PaymentProviderError(
      status === 401
        ? `Mercado Pago rechazó la conexión al ${init.action}: vuelve a conectar la cuenta.`
        : `Mercado Pago contestó con un error al ${init.action} (${reason}).`,
      status,
      // Al registro va la respuesta completa (recortada): el código de Mercado Pago dice la causa.
      `HTTP ${response.status} ${init.method ?? "GET"} ${path.split("?")[0]}: ${text.slice(0, 1500)}`,
    );
  }
  return data as T;
}

type MpErrorBody = {
  message?: string;
  error?: string;
  errors?: Array<{ code?: string; message?: string; details?: unknown }>;
  cause?: Array<{ code?: string | number; description?: string }>;
};

/**
 * Causa legible del error. La API de Orders contesta `{ errors: [{ code, message, details }] }`;
 * OAuth y las APIs viejas, `{ message, error, cause }`. Exportada para sus pruebas.
 */
export function errorReason(data: unknown): string | null {
  const body = (data ?? null) as MpErrorBody | null;
  if (!body || typeof body !== "object") return null;
  const parts: string[] = [];
  for (const item of body.errors ?? []) {
    const details = Array.isArray(item.details) ? item.details.map(String).join("; ") : "";
    const text = [item.code, item.message, details].filter(Boolean).join(": ");
    if (text) parts.push(text);
  }
  for (const item of body.cause ?? []) {
    const text = [item.code, item.description].filter(Boolean).join(": ");
    if (text) parts.push(String(text));
  }
  if (parts.length === 0) {
    const text = body.message ?? body.error;
    if (text) parts.push(text);
  }
  return parts.length > 0 ? parts.join(" | ").slice(0, 300) : null;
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

/**
 * Estado de la orden → estado normalizado. `processed` cubre `accredited` y `partially_refunded`
 * (lo reembolsado se lee de `transactions.refunds`). Lo que espera al comprador o al banco es
 * `pending`; `canceled` (también por vencida) no mueve dinero.
 */
const STATUS: Record<string, NormalizedPaymentStatus> = {
  processed: "approved",
  created: "pending",
  processing: "pending",
  at_terminal: "pending",
  action_required: "pending",
  refunded: "refunded",
  charged_back: "charged_back",
  canceled: "cancelled",
  cancelled: "cancelled",
  expired: "cancelled",
  failed: "rejected",
};

const toCents = (value: unknown) => {
  const number = Number(value ?? 0);
  return Number.isFinite(number) ? Math.round(number * 100) : 0;
};

/** Pesos como los pide la API de Orders: texto con dos decimales. */
const toAmount = (cents: number) => (cents / 100).toFixed(2);

/** Duración ISO 8601 desde ahora hasta `expiresAt` (`PT48H`), al menos una hora. */
function isoDuration(expiresAt: number, now: number): string {
  return `PT${Math.max(1, Math.ceil((expiresAt - now) / 3_600_000))}H`;
}

type MpOrder = {
  id?: string;
  status?: string;
  status_detail?: string;
  external_reference?: string | null;
  total_amount?: string | number;
  total_paid_amount?: string | number;
  user_id?: string | number;
  last_updated_date?: string | null;
  checkout_url?: string;
  transactions?: {
    payments?: Array<{
      id?: string;
      amount?: string | number;
      paid_amount?: string | number;
      status?: string;
      payment_method?: { id?: string; type?: string } | null;
    }>;
    refunds?: Array<{ id?: string; amount?: string | number; status?: string }>;
  } | null;
};

/** La orden como la ve el resto del sistema (D-18.2). Exportada para sus pruebas. */
export function normalizeOrder(data: MpOrder, fallbackId: string): NormalizedPayment {
  const payments = data.transactions?.payments ?? [];
  const status = STATUS[data.status ?? ""] ?? "pending";
  const paid =
    toCents(data.total_paid_amount) ||
    payments.reduce((sum, payment) => sum + toCents(payment.paid_amount), 0);
  const refunded = (data.transactions?.refunds ?? [])
    .filter((refund) => refund.status !== "failed" && refund.status !== "rejected")
    .reduce((sum, refund) => sum + toCents(refund.amount), 0);
  const method = payments[0]?.payment_method;
  return {
    externalPaymentId: String(data.id ?? fallbackId),
    externalReference: data.external_reference ?? "",
    collectorId: String(data.user_id ?? ""),
    // Lo que se pagó; mientras no hay pago, lo que se pidió (no mueve dinero).
    amountCents:
      paid ||
      toCents(data.total_amount) ||
      payments.reduce((sum, payment) => sum + toCents(payment.amount), 0),
    refundedCents: refunded,
    status,
    method: method?.type ?? method?.id ?? null,
    approvedAt:
      status === "approved" && data.last_updated_date ? Date.parse(data.last_updated_date) : null,
    providerStatus: data.status ?? null,
  };
}

/** Errores de terminal con su causa para la persona (Fase 21). Exportada para sus pruebas. */
export function terminalError(error: unknown, action: "setup" | "charge"): unknown {
  if (!(error instanceof PaymentProviderError)) return error;
  const detail = error.detail ?? "";
  if (detail.includes("already_queued_order_for_terminal")) {
    return new PaymentProviderError(
      "La terminal ya tiene un cobro en espera: termínalo o cancélalo y vuelve a intentar.",
      409,
      detail,
    );
  }
  if (detail.includes("terminal_owner")) {
    return new PaymentProviderError(
      "Esa terminal no es de la cuenta de Mercado Pago conectada aquí.",
      409,
      detail,
    );
  }
  if (detail.includes("store_pos_not_found")) {
    return new PaymentProviderError(
      "La terminal no está ligada a una sucursal y caja. Hazlo en la app de Mercado Pago y vuelve a buscarla.",
      409,
      detail,
    );
  }
  if (/^HTTP 412/.test(detail)) {
    return new PaymentProviderError(
      "Esa caja ya tiene otra terminal en modo punto de venta. Cámbiala a modo normal en la terminal o usa otra caja.",
      409,
      detail,
    );
  }
  if (action === "charge" && /^HTTP 40[04]/.test(detail)) {
    return new PaymentProviderError(
      "Mercado Pago no aceptó el cobro en la terminal. Revisa que esté encendida, en modo punto de venta y con internet.",
      409,
      detail,
    );
  }
  return error;
}

/** Errores del reembolso con su causa para la persona (Fase 22). Exportada para sus pruebas. */
export function refundError(error: unknown): unknown {
  if (!(error instanceof PaymentProviderError)) return error;
  const detail = error.detail ?? "";
  const known: Array<[string, string]> = [
    ["order_already_refunded", "Ese pago ya se reembolsó completo en Mercado Pago."],
    [
      "order_refund_already_in_process",
      "Ya hay un reembolso en proceso para ese pago: espera unos minutos y revisa la venta.",
    ],
    ["refund_amount_exceeds", "El monto pasa de lo que queda por reembolsar de ese pago."],
    [
      "cannot_refund_order",
      "Mercado Pago no deja reembolsar este pago (por su antigüedad o su medio de pago). Revísalo en la app de Mercado Pago.",
    ],
  ];
  for (const [code, message] of known) {
    if (detail.includes(code)) return new PaymentProviderError(message, 409, detail);
  }
  return error;
}

type ReleaseConfig = { columns?: Array<{ key?: string }> } & Record<string, unknown>;

/** Fecha como la pide el reporte: UTC sin milisegundos (`2026-12-01T00:00:00Z`). */
const reportDate = (ms: number) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");

/**
 * La configuración del reporte de liberaciones (D-22.4): si la cuenta no tiene, Runa pone la suya;
 * si tiene, sólo le agrega las columnas que faltan y deja lo demás como está.
 */
async function ensureReleaseConfig(token: string): Promise<void> {
  const path = "/v1/account/release_report/config";
  let current: ReleaseConfig | null = null;
  try {
    current = await call<ReleaseConfig>(path, {
      token,
      action: "leer la configuración del reporte",
    });
  } catch (error) {
    const missing = error instanceof PaymentProviderError && /^HTTP 404/.test(error.detail ?? "");
    if (!missing) throw error;
  }
  if (!current) {
    await call<unknown>(path, {
      method: "POST",
      token,
      action: "configurar el reporte de liberaciones",
      body: {
        columns: RELEASE_REPORT_COLUMNS.map((key) => ({ key })),
        file_name_prefix: "runa-stock-liberaciones",
        frequency: { hour: 0, value: 1, type: "monthly" },
        separator: ";",
        display_timezone: "GMT-06",
        report_translation: "en",
        include_withdrawal_at_end: false,
        scheduled: false,
        execute_after_withdrawal: false,
      },
    });
    return;
  }
  const keys = new Set((current.columns ?? []).map((column) => column.key));
  const missing = RELEASE_REPORT_COLUMNS.filter((key) => !keys.has(key));
  if (missing.length === 0) return;
  await call<unknown>(path, {
    method: "PUT",
    token,
    action: "configurar el reporte de liberaciones",
    body: { ...current, columns: [...(current.columns ?? []), ...missing.map((key) => ({ key }))] },
  });
}

type MpTerminal = {
  id?: string;
  pos_id?: string | number | null;
  store_id?: string | number | null;
  operating_mode?: string | null;
};

const idOrNull = (value: unknown) =>
  value === null || value === undefined || value === "" ? null : String(value);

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
    const amount = toAmount(input.amountCents);
    const data = await call<MpOrder>("/v1/orders", {
      method: "POST",
      token: tokens.accessToken,
      action: "crear el cobro",
      // Un intento, una orden: si la red corta y se reintenta, Mercado Pago no duplica.
      idempotencyKey: randomUUID(),
      body: {
        type: "online",
        processing_mode: "manual",
        total_amount: amount,
        external_reference: input.externalReference,
        description: input.title.slice(0, 250),
        expiration_time: isoDuration(input.expiresAt, Date.now()),
        items: [{ title: input.title.slice(0, 250), quantity: 1, unit_price: amount }],
        ...(input.payerEmail ? { payer: { email: input.payerEmail } } : {}),
        config: {
          online: {
            success_url: input.backUrl,
            failure_url: input.backUrl,
            pending_url: input.backUrl,
            auto_return: "approved",
          },
          // Sin OXXO ni pagos en efectivo al confirmar: el enlace vence en 48 h (§6.3).
          ...(input.excludeDelayedMethods
            ? { payment_method: { not_allowed_types: ["ticket", "atm"] } }
            : {}),
        },
      },
    });
    if (!data.id || !data.checkout_url) {
      throw new PaymentProviderError("Mercado Pago no devolvió el enlace de pago.", 502);
    }
    return { checkoutId: data.id, url: data.checkout_url, expiresAt: input.expiresAt };
  },

  async getPayment(tokens, externalPaymentId): Promise<NormalizedPayment> {
    const data = await call<MpOrder>(`/v1/orders/${encodeURIComponent(externalPaymentId)}`, {
      token: tokens.accessToken,
      action: "consultar el pago",
    });
    const payment = normalizeOrder(data, externalPaymentId);
    // La orden se leyó con el token de la cuenta: si no trae `user_id`, es de esa cuenta.
    return payment.collectorId ? payment : { ...payment, collectorId: tokens.externalUserId };
  },

  async listTerminals(tokens) {
    const terminals: MpTerminal[] = [];
    // Pocas por cuenta; dos páginas de 50 sobran.
    for (let offset = 0; offset < 100; offset += 50) {
      const data = await call<{ data?: { terminals?: MpTerminal[] }; paging?: { total?: number } }>(
        `/terminals/v1/list?limit=50&offset=${offset}`,
        { token: tokens.accessToken, action: "buscar tus terminales" },
      );
      const page = data.data?.terminals ?? [];
      terminals.push(...page);
      if (page.length < 50) break;
    }
    return terminals
      .filter((terminal): terminal is MpTerminal & { id: string } => Boolean(terminal.id))
      .map((terminal) => ({
        id: terminal.id,
        operatingMode: terminal.operating_mode ?? null,
        storeId: idOrNull(terminal.store_id),
        posId: idOrNull(terminal.pos_id),
      }));
  },

  async activateTerminal(tokens, terminalId) {
    try {
      await call<unknown>("/terminals/v1/setup", {
        method: "PATCH",
        token: tokens.accessToken,
        action: "activar la terminal",
        body: { terminals: [{ id: terminalId, operating_mode: "PDV" }] },
      });
    } catch (error) {
      throw terminalError(error, "setup");
    }
  },

  async createTerminalCharge(tokens, input) {
    let data: MpOrder;
    try {
      data = await call<MpOrder>("/v1/orders", {
        method: "POST",
        token: tokens.accessToken,
        action: "mandar el cobro a la terminal",
        idempotencyKey: input.idempotencyKey,
        body: {
          type: "point",
          external_reference: input.externalReference,
          description: input.description.slice(0, 150),
          transactions: { payments: [{ amount: toAmount(input.amountCents) }] },
          config: { point: { terminal_id: input.terminalId } },
        },
      });
    } catch (error) {
      throw terminalError(error, "charge");
    }
    if (!data.id) throw new PaymentProviderError("Mercado Pago no devolvió el cobro.", 502);
    return { orderId: data.id, providerStatus: data.status ?? null };
  },

  async requestReleaseReport(tokens, range) {
    await ensureReleaseConfig(tokens.accessToken);
    const data = await call<{ id?: number | string }>("/v1/account/release_report", {
      method: "POST",
      token: tokens.accessToken,
      action: "pedir el reporte de liberaciones",
      body: { begin_date: reportDate(range.beginDate), end_date: reportDate(range.endDate) },
    });
    if (data?.id === undefined || data.id === null) {
      throw new PaymentProviderError("Mercado Pago no devolvió el reporte pedido.", 502);
    }
    return { taskId: String(data.id) };
  },

  async getReleaseReportTask(tokens, taskId) {
    const data = await call<{ status?: string; file_name?: string | null }>(
      `/v1/account/release_report/task/${encodeURIComponent(taskId)}`,
      { token: tokens.accessToken, action: "revisar el reporte de liberaciones" },
    );
    const status = String(data?.status ?? "").toLowerCase();
    return {
      fileName: data?.file_name || null,
      failed: /error|fail|cancel/.test(status),
    };
  },

  async downloadReleaseReport(tokens, fileName) {
    return call<string>(`/v1/account/release_report/${encodeURIComponent(fileName)}`, {
      token: tokens.accessToken,
      action: "bajar el reporte de liberaciones",
      raw: true,
    });
  },

  async refundPayment(tokens, orderId, input) {
    const path = `/v1/orders/${encodeURIComponent(orderId)}`;
    let body: unknown;
    if (input.amountCents !== null) {
      // Parcial: va con el id del pago de la orden (una transacción por reembolso).
      const order = await call<MpOrder>(path, {
        token: tokens.accessToken,
        action: "consultar el pago",
      });
      const paymentId = order.transactions?.payments?.[0]?.id;
      if (!paymentId) {
        throw new PaymentProviderError("Mercado Pago no devolvió el pago a reembolsar.", 502);
      }
      body = { transactions: [{ id: paymentId, amount: toAmount(input.amountCents) }] };
    }
    try {
      await call<MpOrder>(`${path}/refund`, {
        method: "POST",
        token: tokens.accessToken,
        action: "reembolsar el pago",
        idempotencyKey: input.idempotencyKey,
        body,
      });
    } catch (error) {
      // La misma petición ya entró (doble toque o reintento): basta con consultar cómo quedó.
      const repeated =
        error instanceof PaymentProviderError &&
        (error.detail ?? "").includes("idempotency_key_already_used");
      if (!repeated) throw refundError(error);
    }
    // La respuesta del reembolso no trae todo (referencia, cobrador): se consulta la orden.
    return mercadoPagoProvider.getPayment(tokens, orderId);
  },

  async cancelTerminalCharge(tokens, orderId) {
    const data = await call<MpOrder>(`/v1/orders/${encodeURIComponent(orderId)}/cancel`, {
      method: "POST",
      token: tokens.accessToken,
      action: "cancelar el cobro en la terminal",
      idempotencyKey: `cancel-${orderId}`,
      // Sin esto, una orden que ya llegó a la terminal no se deja cancelar.
      headers: { "x-allow-cancelable-status": "at_terminal" },
    });
    return data?.status ?? null;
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

  /** Evento "Order (Mercado Pago)": `{ type: "order", action: "order.…", data: { id: "ORD…" } }`. */
  parseWebhook(body, url) {
    const value = body as { type?: string; topic?: string; data?: { id?: unknown } } | null;
    const type = value?.type ?? value?.topic ?? url.searchParams.get("type");
    const topic = url.searchParams.get("topic");
    if ((type && type !== "order") || (topic && topic !== "order")) return null;
    const id = value?.data?.id ?? url.searchParams.get("data.id") ?? url.searchParams.get("id");
    if (typeof id !== "string") return null;
    return /^[A-Za-z0-9]{1,64}$/.test(id) ? { externalPaymentId: id } : null;
  },
};
