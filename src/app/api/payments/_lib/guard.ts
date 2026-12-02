import "server-only";
import { NextResponse } from "next/server";
import { getPaymentProvider } from "@/entities/payment/server";
import { PaymentProviderError, type PaymentProvider } from "@/entities/payment/model/provider";
import { logger } from "@/shared/lib/logger";
import { inventoryErrorResponse } from "../../inventory/_lib/guard";

/** El adaptador del segmento `[provider]`, o 404 si no existe aquí (el simulado, en producción). */
export function providerOr404(
  id: string,
): { ok: true; provider: PaymentProvider } | { ok: false; response: NextResponse } {
  const provider = getPaymentProvider(id);
  if (provider) return { ok: true, provider };
  return { ok: false, response: NextResponse.json({ error: "No encontrado" }, { status: 404 }) };
}

/**
 * Errores del proveedor con su mensaje para la persona (dice de quién es el problema, FIX-1944);
 * los de inventario como siempre.
 */
export function paymentErrorResponse(
  context: string,
  error: unknown,
  details: Record<string, unknown>,
): NextResponse {
  if (error instanceof PaymentProviderError) {
    logger.serverError(context, error, { ...details, detail: error.detail });
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  return inventoryErrorResponse(context, error, details);
}
