import { NextResponse } from "next/server";
import { encodeFakePayment, getPaymentProvider, loadFreshTokens } from "@/entities/payment/server";
import { intentDocId, parseExternalReference } from "@/entities/payment";
import { getAdminFirestore } from "@/shared/api/firebase-admin";
import { formatCents } from "@/shared/lib/format";
import { applyAndNotify } from "../../_lib/apply";
import { safeReturnTo, withResult } from "../../_lib/urls";

/**
 * Caja del proveedor **simulado** (D-18.6): sólo existe fuera de producción o con emuladores, y
 * sólo para `fake`. El GET enseña "Pagar $X (simulado)"; el POST hace lo que haría Mercado Pago
 * (aprobar o rechazar el pago y avisar) y regresa al seguimiento. Así se prueba el flujo completo
 * sin cuentas reales.
 */
function fakeOr404(provider: string) {
  return provider === "fake" ? getPaymentProvider("fake") : null;
}

function page(input: { ref: string; amountCents: number; back: string }) {
  const escape = (value: string) => value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
  const hidden = (name: string, value: string) =>
    `<input type="hidden" name="${name}" value="${escape(value)}">`;
  const fields =
    hidden("ref", input.ref) +
    hidden("amount", String(input.amountCents)) +
    hidden("back", input.back);
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pago simulado</title>
<style>body{font-family:system-ui,sans-serif;max-width:420px;margin:48px auto;padding:0 16px;color:#111;background:#fafafa}h1{font-size:20px}p{color:#555}.monto{font:600 28px ui-monospace,monospace;color:#111}form{display:inline}button{font:inherit;padding:10px 16px;border-radius:8px;border:1px solid #ccc;margin:4px 4px 0 0;cursor:pointer}.ok{background:#111;color:#fff;border-color:#111}</style></head>
<body><h1>Pago simulado</h1><p>Esto no es Mercado Pago: es el proveedor de prueba de Runa Stock (sólo en desarrollo). No se cobra nada.</p>
<p class="monto">${escape(formatCents(input.amountCents))}</p>
<form method="post">${fields}<input type="hidden" name="status" value="approved"><button class="ok">Pagar (aprobado)</button></form>
<form method="post">${fields}<input type="hidden" name="status" value="rejected"><button>Rechazar tarjeta</button></form>
</body></html>`;
}

export async function GET(request: Request, context: RouteContext<"/api/payments/[provider]/pay">) {
  if (!fakeOr404((await context.params).provider)) {
    return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  }
  const url = new URL(request.url);
  const ref = url.searchParams.get("ref") ?? "";
  const amountCents = Number(url.searchParams.get("amount"));
  if (!parseExternalReference(ref) || !Number.isInteger(amountCents) || amountCents <= 0) {
    return NextResponse.json({ error: "Enlace inválido" }, { status: 400 });
  }
  return new NextResponse(page({ ref, amountCents, back: url.searchParams.get("back") ?? "" }), {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}

export async function POST(
  request: Request,
  context: RouteContext<"/api/payments/[provider]/pay">,
) {
  const provider = fakeOr404((await context.params).provider);
  if (!provider) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  const form = await request.formData();
  const ref = String(form.get("ref") ?? "");
  const amountCents = Number(form.get("amount"));
  const status = form.get("status") === "rejected" ? "rejected" : "approved";
  const reference = parseExternalReference(ref);
  const db = getAdminFirestore();
  if (!reference || !db || !Number.isInteger(amountCents)) {
    return NextResponse.json({ error: "Enlace inválido" }, { status: 400 });
  }
  const intent = (
    await db
      .collection("paymentIntents")
      .doc(intentDocId(reference.workspaceId, reference.intentId))
      .get()
  ).data();
  if (!intent) return NextResponse.json({ error: "Ese cobro no existe" }, { status: 404 });
  const { tokens } = await loadFreshTokens(db, provider, {
    workspaceId: reference.workspaceId,
    locationId: String(intent.locationId),
    allowDisconnected: true,
  });
  // Lo mismo que haría el webhook: consultar el pago con el token de la ubicación y aplicarlo.
  const id = encodeFakePayment({ ref, amountCents, status, refundedCents: 0, n: Date.now() });
  const payment = await provider.getPayment(tokens, id);
  await applyAndNotify(db, { workspaceId: reference.workspaceId, provider: "fake", payment });
  const fallback = new URL("/", request.url).toString();
  const back = await safeReturnTo(
    db,
    reference.workspaceId,
    String(form.get("back") ?? ""),
    fallback,
  );
  return NextResponse.redirect(
    withResult(back, status === "approved" ? "pagado" : "rechazado"),
    303,
  );
}
