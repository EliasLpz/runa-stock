import "server-only";
import { fakeProvider, isFakeProviderAvailable } from "./api/providers/fake.server";
import type { PaymentProvider } from "./model/provider";

/** Punto de entrada **sólo de servidor** del cobro en línea (FIX-2018). */
export { applyPayment } from "./api/apply-payment.server";
export type { ApplyPaymentResult } from "./api/apply-payment.server";
export {
  decodeFakePayment,
  encodeFakePayment,
  FAKE_COLLECTOR_ID,
  fakePaymentBaseId,
  isFakeProviderAvailable,
} from "./api/providers/fake.server";

/**
 * El adaptador por su id (el segmento `[provider]` de las rutas). `null` si no existe o no está
 * disponible aquí: el simulado sólo fuera de producción o con emuladores (D-18.6).
 */
export function getPaymentProvider(id: string): PaymentProvider | null {
  if (id === "fake") return isFakeProviderAvailable() ? fakeProvider : null;
  return null;
}
