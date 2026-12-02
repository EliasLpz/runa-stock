import { NextResponse } from "next/server";
import { getFeatureFlagsOnServer } from "@/entities/feature-flags/server";
import { loadActorName, loadWorkspaceActor } from "@/entities/member/server";
import { locationExists } from "@/entities/payment-details/server";
import {
  canActorManagePayments,
  consumeConnectState,
  saveConnection,
} from "@/entities/payment/server";
import { PaymentProviderError } from "@/entities/payment/model/provider";
import { getAdminFirestore } from "@/shared/api/firebase-admin";
import { logger } from "@/shared/lib/logger";
import { providerOr404 } from "../../_lib/guard";
import { callbackUrl, platformBaseUrl, withResult } from "../../_lib/urls";

/**
 * Regreso del OAuth (Fase 18, §6.2). No lleva sesión: lo que da permiso es el `state` de un solo
 * uso que guardó `/connect` para esa persona y esa ubicación. Antes de guardar se vuelve a revisar
 * que la persona siga siendo admin de esa ubicación y que la bandera siga encendida para la bodega.
 * Siempre termina redirigiendo a la pantalla de origen con `?pago=conectado` o `?pago=error`.
 */
export async function GET(
  request: Request,
  context: RouteContext<"/api/payments/[provider]/callback">,
) {
  const found = providerOr404((await context.params).provider);
  if (!found.ok) return found.response;
  const { provider } = found;
  const url = new URL(request.url);
  const fallback = `${platformBaseUrl()}/login`;
  const back = (target: string, result: string, reason?: string) =>
    NextResponse.redirect(withResult(target || fallback, result, reason), 303);

  const db = getAdminFirestore();
  if (!db) return back(fallback, "error", "servidor");
  const state = url.searchParams.get("state") ?? "";
  const consumed = await consumeConnectState(db, { provider: provider.id, state });
  if (!consumed.ok) return back(consumed.returnTo ?? fallback, "error", consumed.reason);
  const { workspaceId, locationId, uid, codeVerifier, returnTo } = consumed.state;

  const code = url.searchParams.get("code");
  if (!code || url.searchParams.get("error")) return back(returnTo, "error", "cancelado");

  try {
    const actor = await loadWorkspaceActor(db, workspaceId, { uid, isPlatformAdmin: false });
    const workspace = (await db.collection("workspaces").doc(workspaceId).get()).data();
    const flags = await getFeatureFlagsOnServer({
      featureOverrides: actor?.workspace.featureOverrides,
      featurePilots: actor?.workspace.featurePilots,
    });
    if (
      !actor ||
      workspace?.status !== "active" ||
      !(flags?.enableOnlinePayments ?? false) ||
      !canActorManagePayments(actor, locationId) ||
      !(await locationExists(db, workspaceId, locationId))
    ) {
      return back(returnTo, "error", "permiso");
    }
    const tokens = await provider.exchangeCode({
      code,
      codeVerifier,
      redirectUri: callbackUrl(provider.id),
    });
    await saveConnection(db, {
      provider: provider.id,
      workspaceId,
      locationId,
      tokens,
      connectedBy: uid,
      connectedByName: await loadActorName(db, uid),
    });
    return back(returnTo, "conectado");
  } catch (error) {
    logger.serverError("GET /api/payments/[provider]/callback", error, {
      workspaceId,
      locationId,
      detail: error instanceof PaymentProviderError ? error.detail : undefined,
    });
    return back(
      returnTo,
      "error",
      error instanceof PaymentProviderError ? "proveedor" : "servidor",
    );
  }
}
