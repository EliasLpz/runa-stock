/**
 * Capa de proveedores de cobro en línea (Fase 18, D-18.2, §8 del análisis). Sólo tipos, sin I/O:
 * nada fuera de un adaptador (`api/providers/*.server.ts`) sabe que existe Mercado Pago. Ventas,
 * cotizaciones, tickets y pantallas sólo conocen "intento de pago", "abono en línea" y "cuenta
 * conectada".
 */

export const PAYMENT_PROVIDER_IDS = ["mercadopago", "fake"] as const;
export type PaymentProviderId = (typeof PAYMENT_PROVIDER_IDS)[number];

export const PAYMENT_PROVIDER_LABELS: Record<PaymentProviderId, string> = {
  mercadopago: "Mercado Pago",
  fake: "Pago de prueba",
};

export function isPaymentProviderId(value: unknown): value is PaymentProviderId {
  return typeof value === "string" && (PAYMENT_PROVIDER_IDS as readonly string[]).includes(value);
}

/** Lo que devuelve el proveedor al conectar o renovar. Se guarda cifrado (`paymentSecrets`). */
export type ProviderTokens = {
  accessToken: string;
  /** `null` si el proveedor no lo da (sin `offline_access`). */
  refreshToken: string | null;
  /** Milisegundos; `null` si no vence. */
  expiresAt: number | null;
  /** Id de la cuenta en el proveedor (el "cobrador" que se valida en cada pago). */
  externalUserId: string;
  /** Correo o apodo para enseñar al admin que conectó; nunca al público. */
  externalLabel: string | null;
  /** `false` con credenciales de prueba (sandbox). */
  liveMode: boolean;
};

/** Cobro que se pide al proveedor (una orden de Checkout Pro, en Mercado Pago). */
export type CheckoutInput = {
  /** `{wid}:{intentId}`: lo único con lo que el webhook encuentra el intento. */
  externalReference: string;
  amountCents: number;
  /** "Venta V-0012 · Punto Mercado": lo que ve el cliente al pagar. */
  title: string;
  /**
   * Webhook con `w` y `l` para saber con qué token consultar. Lo usa el simulado; Mercado Pago avisa
   * al webhook de la aplicación y la ubicación sale del intento (`locateCheckout`).
   */
  notificationUrl: string;
  /** Regreso al seguimiento del pedido en el dominio de la tienda. */
  backUrl: string;
  expiresAt: number;
  payerEmail?: string | null;
  /** Excluir OXXO y efectivo (tardan días, D-P9). */
  excludeDelayedMethods: boolean;
};

export type CheckoutResult = { checkoutId: string; url: string; expiresAt: number };

export const NORMALIZED_PAYMENT_STATUSES = [
  "pending",
  "approved",
  "rejected",
  "refunded",
  "charged_back",
  "cancelled",
] as const;
export type NormalizedPaymentStatus = (typeof NORMALIZED_PAYMENT_STATUSES)[number];

/** Un pago tal como lo cuenta el proveedor al consultarlo (nunca el cuerpo del webhook, D-18.4). */
export type NormalizedPayment = {
  externalPaymentId: string;
  /** `{wid}:{intentId}` */
  externalReference: string;
  /** Debe coincidir con `paymentAccounts.externalUserId` de la ubicación. */
  collectorId: string;
  amountCents: number;
  /** Reembolsado hasta ahora (un reembolso parcial deja el pago `approved`). */
  refundedCents: number;
  status: NormalizedPaymentStatus;
  /** "credit_card", "debit_card", "account_money", "ticket"…, sólo para mostrar. */
  method: string | null;
  approvedAt: number | null;
  /**
   * Estado tal como lo dice el proveedor (Fase 21): distingue la orden que espera en la terminal
   * (`at_terminal`) de la que pide algo en la terminal (`action_required`). Sólo para mostrar.
   */
  providerStatus?: string | null;
};

/** Terminal física del proveedor (Fase 21, D-21.3). */
export type ProviderTerminal = {
  id: string;
  /** Modo de operación tal como lo dice el proveedor (`PDV`, `STANDALONE`…). */
  operatingMode: string | null;
  storeId: string | null;
  posId: string | null;
};

/** Cobro que se manda a una terminal (Fase 21, D-21.4). */
export type TerminalChargeInput = {
  terminalId: string;
  /** `{wid}_{intentId}`, como en línea. */
  externalReference: string;
  amountCents: number;
  /** Lo que ve el cliente en la terminal. */
  description: string;
  /** El intento: si la red corta y se reintenta, el proveedor no duplica. */
  idempotencyKey: string;
};

export type TerminalChargeResult = { orderId: string; providerStatus: string | null };

/** Reembolso pedido desde Runa (Fase 22, D-22.1). */
export type RefundInput = {
  /** `null` = todo lo que queda del pago. */
  amountCents: number | null;
  /** Lo que Runa ya tenía reembolsado de ese pago (el simulador no guarda estado). */
  refundedCents: number;
  /** Fija por pago, monto y lo ya reembolsado: un doble toque no devuelve dos veces. */
  idempotencyKey: string;
};

/** Error con mensaje para la persona y de quién es el problema (lección de FIX-1944). */
export class PaymentProviderError extends Error {
  constructor(
    message: string,
    readonly status: number = 502,
    readonly detail?: string,
  ) {
    super(message);
    this.name = "PaymentProviderError";
  }
}

export interface PaymentProvider {
  id: PaymentProviderId;
  label: string;
  // Conexión (OAuth con PKCE)
  authorizeUrl(input: { state: string; codeChallenge: string; redirectUri: string }): string;
  exchangeCode(input: {
    code: string;
    codeVerifier: string;
    redirectUri: string;
  }): Promise<ProviderTokens>;
  /** Rota el refresh si el proveedor lo hace; quien llama guarda el par nuevo. */
  refresh(tokens: ProviderTokens): Promise<ProviderTokens>;
  // Cobro
  createCheckout(tokens: ProviderTokens, input: CheckoutInput): Promise<CheckoutResult>;
  getPayment(tokens: ProviderTokens, externalPaymentId: string): Promise<NormalizedPayment>;
  // Webhook
  verifyWebhook(request: Request, rawBody: string, secret: string | undefined): Promise<boolean>;
  parseWebhook(body: unknown, url: URL): { externalPaymentId: string } | null;
  // Terminal (Fase 21): sólo los proveedores que la tienen.
  listTerminals?(tokens: ProviderTokens): Promise<ProviderTerminal[]>;
  /** Pone la terminal en modo punto de venta (la integración). */
  activateTerminal?(tokens: ProviderTokens, terminalId: string): Promise<void>;
  createTerminalCharge?(
    tokens: ProviderTokens,
    input: TerminalChargeInput,
  ): Promise<TerminalChargeResult>;
  /** Cancela el cobro, también si ya está en la terminal. Devuelve el estado que quedó. */
  cancelTerminalCharge?(tokens: ProviderTokens, orderId: string): Promise<string | null>;
  // Cuadre (Fase 22, D-22.4): reporte de dinero liberado, asíncrono.
  requestReleaseReport?(
    tokens: ProviderTokens,
    range: { beginDate: number; endDate: number },
  ): Promise<{ taskId: string }>;
  /** `fileName` aparece cuando el reporte ya está listo; `failed` si el proveedor no lo hizo. */
  getReleaseReportTask?(
    tokens: ProviderTokens,
    taskId: string,
  ): Promise<{ fileName: string | null; failed: boolean }>;
  downloadReleaseReport?(tokens: ProviderTokens, fileName: string): Promise<string>;
  /** Reembolsa (Fase 22) y devuelve el pago como queda, ya consultado. */
  refundPayment?(
    tokens: ProviderTokens,
    externalPaymentId: string,
    input: RefundInput,
  ): Promise<NormalizedPayment>;
}
