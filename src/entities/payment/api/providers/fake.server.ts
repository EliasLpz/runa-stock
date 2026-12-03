import "server-only";
import {
  NORMALIZED_PAYMENT_STATUSES,
  PAYMENT_PROVIDER_LABELS,
  PaymentProviderError,
  type NormalizedPayment,
  type NormalizedPaymentStatus,
  type PaymentProvider,
  type ProviderTokens,
} from "../../model/provider";
import { RELEASE_REPORT_COLUMNS } from "../../model/settlement";

/**
 * Proveedor simulado (D-18.6) para emuladores, e2e y `seed:presentacion`: implementa la misma
 * interfaz que Mercado Pago sin salir a internet. "Conecta" regresando directo al callback, el
 * enlace de pago apunta a una ruta local y el pago no se guarda en ningún lado: su id lleva lo
 * que diría el proveedor al consultarlo (referencia, monto, estado, reembolsado), así que no hay
 * estado escondido entre instancias. Sólo existe fuera de producción o con emuladores
 * (`isFakeProviderAvailable`); en producción `getPaymentProvider("fake")` da `null`.
 */
export const FAKE_COLLECTOR_ID = "fake-collector";

/** La terminal del simulador (Fase 21, D-21.9): ya en modo punto de venta. */
export const FAKE_TERMINAL_ID = "FAKE_POINT__SIMULADA0001";

export function isFakeProviderAvailable(): boolean {
  return process.env.NODE_ENV !== "production" || Boolean(process.env.FIRESTORE_EMULATOR_HOST);
}

type FakePaymentData = {
  ref: string;
  amountCents: number;
  status: NormalizedPaymentStatus;
  refundedCents: number;
  /** Para que dos pagos iguales tengan ids distintos (pagar dos veces el mismo enlace). */
  n: number;
  collectorId?: string;
};

/** El "id del pago" simulado: base64url del pago entero. */
export function encodeFakePayment(data: FakePaymentData): string {
  return `fake-${Buffer.from(JSON.stringify(data)).toString("base64url")}`;
}

export function decodeFakePayment(id: string): FakePaymentData | null {
  if (!id.startsWith("fake-")) return null;
  try {
    const data = JSON.parse(Buffer.from(id.slice(5), "base64url").toString("utf8")) as unknown;
    if (!data || typeof data !== "object") return null;
    const value = data as Record<string, unknown>;
    if (
      typeof value.ref !== "string" ||
      typeof value.amountCents !== "number" ||
      typeof value.refundedCents !== "number" ||
      typeof value.n !== "number" ||
      !(NORMALIZED_PAYMENT_STATUSES as readonly string[]).includes(String(value.status))
    ) {
      return null;
    }
    return value as FakePaymentData;
  } catch {
    return null;
  }
}

/**
 * Otro estado del mismo pago (un reembolso parcial o total, un contracargo): el id "base" se
 * conserva para que la bitácora del webhook y el intento lo reconozcan como el mismo pago.
 */
export function fakePaymentBaseId(id: string): string {
  const data = decodeFakePayment(id);
  if (!data) return id;
  return encodeFakePayment({ ...data, status: "approved", refundedCents: 0 });
}

function fakeTokens(seed: string): ProviderTokens {
  return {
    accessToken: `fake-access-${seed}`,
    refreshToken: `fake-refresh-${seed}`,
    expiresAt: Date.now() + 180 * 24 * 60 * 60 * 1000,
    externalUserId: FAKE_COLLECTOR_ID,
    externalLabel: "vendedor.prueba@example.com",
    liveMode: false,
  };
}

export const fakeProvider: PaymentProvider = {
  id: "fake",
  label: PAYMENT_PROVIDER_LABELS.fake,

  authorizeUrl({ state, redirectUri }) {
    const url = new URL(redirectUri);
    url.searchParams.set("code", `fake-code-${state.slice(0, 8)}`);
    url.searchParams.set("state", state);
    return url.toString();
  },

  async exchangeCode({ code }) {
    if (!code.startsWith("fake-code-")) {
      throw new PaymentProviderError("El código de prueba no es válido", 400);
    }
    return fakeTokens(code.slice(10));
  },

  async refresh(tokens) {
    return { ...fakeTokens(String(Date.now())), externalLabel: tokens.externalLabel };
  },

  async createCheckout(_tokens, input) {
    const origin = new URL(input.notificationUrl).origin;
    const url = new URL("/api/payments/fake/pay", origin);
    url.searchParams.set("ref", input.externalReference);
    url.searchParams.set("amount", String(input.amountCents));
    url.searchParams.set("back", input.backUrl);
    // Con OXXO y efectivo (D-P9) la caja simulada ofrece "pagar en OXXO" (queda pendiente).
    if (!input.excludeDelayedMethods) url.searchParams.set("delayed", "1");
    return {
      checkoutId: `fake-checkout-${input.externalReference}`,
      url: url.toString(),
      expiresAt: input.expiresAt,
    };
  },

  async getPayment(_tokens, externalPaymentId): Promise<NormalizedPayment> {
    const data = decodeFakePayment(externalPaymentId);
    if (!data) throw new PaymentProviderError("Ese pago de prueba no existe", 404);
    return {
      externalPaymentId: fakePaymentBaseId(externalPaymentId),
      externalReference: data.ref,
      collectorId: data.collectorId ?? FAKE_COLLECTOR_ID,
      amountCents: data.amountCents,
      refundedCents: data.refundedCents,
      status: data.status,
      method: "fake",
      approvedAt: data.status === "pending" ? null : Date.now(),
      providerStatus: null,
    };
  },

  async listTerminals() {
    return [
      { id: FAKE_TERMINAL_ID, operatingMode: "PDV", storeId: "fake-store", posId: "fake-pos" },
    ];
  },

  async activateTerminal(_tokens, terminalId) {
    if (terminalId !== FAKE_TERMINAL_ID) {
      throw new PaymentProviderError("Esa terminal no es de la cuenta conectada aquí.", 409);
    }
  },

  /** La terminal simulada aprueba: "Revisar" encuentra el pago hecho. */
  async createTerminalCharge(_tokens, input) {
    if (input.terminalId !== FAKE_TERMINAL_ID) {
      throw new PaymentProviderError("Esa terminal no es de la cuenta conectada aquí.", 409);
    }
    const orderId = encodeFakePayment({
      ref: input.externalReference,
      amountCents: input.amountCents,
      status: "approved",
      refundedCents: 0,
      n: Date.now(),
    });
    return { orderId, providerStatus: "at_terminal" };
  },

  async cancelTerminalCharge() {
    return "canceled";
  },

  /** El simulador no tiene depósitos: su reporte llega listo y vacío (D-22.8). */
  async requestReleaseReport(_tokens, range) {
    return { taskId: `fake-task-${range.beginDate}` };
  },

  async getReleaseReportTask() {
    return { fileName: "fake-liberaciones.csv", failed: false };
  },

  async downloadReleaseReport() {
    return `${RELEASE_REPORT_COLUMNS.join(";")}\n`;
  },

  /** Sin estado: lo ya reembolsado lo dice quien llama. */
  async refundPayment(tokens, externalPaymentId, input) {
    const data = decodeFakePayment(externalPaymentId);
    if (!data) throw new PaymentProviderError("Ese pago de prueba no existe", 404);
    const already = Math.max(data.refundedCents, input.refundedCents);
    const refunded = Math.min(
      data.amountCents,
      already + (input.amountCents ?? data.amountCents - already),
    );
    return fakeProvider.getPayment(
      tokens,
      encodeFakePayment({
        ...data,
        status: refunded >= data.amountCents ? "refunded" : "approved",
        refundedCents: refunded,
      }),
    );
  },

  async verifyWebhook() {
    return true;
  },

  parseWebhook(body) {
    const id = (body as { data?: { id?: unknown } } | null)?.data?.id;
    return typeof id === "string" && id ? { externalPaymentId: id } : null;
  },
};
