import { NextResponse } from "next/server";
import { loadFreshTokens, locateCheckout } from "@/entities/payment/server";
import { PaymentProviderError } from "@/entities/payment/model/provider";
import { getAdminFirestore } from "@/shared/api/firebase-admin";
import { logger } from "@/shared/lib/logger";
import { applyAndNotify } from "../../_lib/apply";
import { providerOr404 } from "../../_lib/guard";

const ID = /^[A-Za-z0-9_-]{1,128}$/;

/**
 * Aviso del proveedor (Fase 18, D-18.4). **Nunca se apaga** (un pago ya hecho se registra aunque
 * la bandera se haya apagado) y **no confía en el cuerpo**: sólo toma el id del pago (la orden en
 * Mercado Pago), lo consulta con el token de su ubicación y `applyPayment` valida referencia,
 * cobrador y monto antes de tocar nada. La ubicación sale de `w` y `l` si vienen en la URL (el
 * simulado) o del intento que guardó ese id (el webhook de la aplicación de Mercado Pago no las
 * trae). Contesta 200 a todo lo que no se debe reintentar.
 */
export async function POST(
  request: Request,
  context: RouteContext<"/api/payments/[provider]/webhook">,
) {
  const found = providerOr404((await context.params).provider);
  if (!found.ok) return found.response;
  const { provider } = found;
  const url = new URL(request.url);
  const raw = await request.text();
  if (!(await provider.verifyWebhook(request, raw, process.env.MP_WEBHOOK_SECRET?.trim()))) {
    return NextResponse.json({ error: "Firma inválida" }, { status: 401 });
  }
  let body: unknown = null;
  try {
    body = raw ? JSON.parse(raw) : null;
  } catch {
    body = null;
  }
  const notice = provider.parseWebhook(body, url);
  if (!notice) return NextResponse.json({ ok: true, ignored: true });
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: "Servidor sin credenciales" }, { status: 503 });
  let workspaceId = url.searchParams.get("w") ?? "";
  let locationId = url.searchParams.get("l") ?? "";
  if (!workspaceId && !locationId) {
    let located: Awaited<ReturnType<typeof locateCheckout>> = null;
    try {
      located = await locateCheckout(db, provider.id, notice.externalPaymentId);
    } catch (error) {
      // Firestore caído: que el proveedor reintente.
      logger.serverError("POST /api/payments/[provider]/webhook", error, { step: "locate" });
      return NextResponse.json({ ok: false }, { status: 500 });
    }
    workspaceId = located?.workspaceId ?? "";
    locationId = located?.locationId ?? "";
  }
  if (!ID.test(workspaceId) || !ID.test(locationId)) {
    return NextResponse.json({ ok: true, ignored: true });
  }
  try {
    const { tokens } = await loadFreshTokens(db, provider, {
      workspaceId,
      locationId,
      allowDisconnected: true,
    });
    const payment = await provider.getPayment(tokens, notice.externalPaymentId);
    const result = await applyAndNotify(db, { workspaceId, provider: provider.id, payment });
    return NextResponse.json({ ok: true, outcome: result.outcome });
  } catch (error) {
    // Sin cuenta o con el proveedor caído: el proveedor reintenta los 5xx; lo demás no sirve
    // reintentarlo.
    const retry = !(error instanceof PaymentProviderError) || error.status >= 500;
    logger.serverError("POST /api/payments/[provider]/webhook", error, {
      workspaceId,
      locationId,
      detail: error instanceof PaymentProviderError ? error.detail : undefined,
    });
    return NextResponse.json({ ok: false }, { status: retry ? 500 : 200 });
  }
}
