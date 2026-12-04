import "server-only";
import { fakeProvider, isFakeProviderAvailable } from "./api/providers/fake.server";
import { mercadoPagoProvider } from "./api/providers/mercadopago.server";
import type { PaymentProvider } from "./model/provider";

/** Punto de entrada **sólo de servidor** del cobro en línea (FIX-2018). */
export {
  accountsToCutFor,
  canActorManagePayments,
  consumeConnectState,
  disconnectAccount,
  loadFreshTokens,
  loadPaymentAccount,
  OAUTH_STATE_TTL_MS,
  paymentRefs,
  saveConnection,
  savePaymentSettings,
  startConnect,
  writeDisconnect,
} from "./api/accounts.server";
export type { ConnectState } from "./api/accounts.server";
export { applyPayment } from "./api/apply-payment.server";
export {
  CHECKOUT_TTL_MS,
  createCheckout,
  expireCheckout,
  loadChargeTarget,
  locateCheckout,
  MIN_ONLINE_CENTS,
} from "./api/checkout.server";
export type { ChargeTarget, CheckoutTarget, CreatedCheckout } from "./api/checkout.server";
export type { ApplyPaymentResult } from "./api/apply-payment.server";
export {
  cancelTerminalCharge,
  createTerminalCharge,
  linkTerminal,
  listAccountTerminals,
  loadPaymentTerminal,
  refreshTerminalCharge,
  syncTerminalCharge,
  unlinkTerminal,
} from "./api/terminal.server";
export type { CreatedTerminalCharge, ListedTerminal } from "./api/terminal.server";
export { appendRefundLog, refundProviderPayment } from "./api/refund.server";
export { processSettlementReport, requestSettlementReport } from "./api/settlement.server";
export type { ProviderRefund } from "./api/refund.server";
export {
  collectsOnOrder,
  createOrderCheckout,
  createOrderTicket,
  findPendingOrder,
  prepareOrder,
} from "./api/order.server";
export type { OrderRequest, PreparedOrder } from "./api/order.server";
export {
  decodeFakePayment,
  encodeFakePayment,
  FAKE_COLLECTOR_ID,
  FAKE_TERMINAL_ID,
  fakePaymentBaseId,
  isFakeProviderAvailable,
} from "./api/providers/fake.server";
export { isMercadoPagoConfigured } from "./api/providers/mercadopago.server";
export { currentTokenKey, decryptToken, encryptToken } from "./api/token-crypto.server";

/**
 * El adaptador por su id (el segmento `[provider]` de las rutas). `null` si no existe o no está
 * disponible aquí: el simulado sólo fuera de producción o con emuladores (D-18.6).
 */
export function getPaymentProvider(id: string): PaymentProvider | null {
  if (id === "mercadopago") return mercadoPagoProvider;
  if (id === "fake") return isFakeProviderAvailable() ? fakeProvider : null;
  return null;
}
