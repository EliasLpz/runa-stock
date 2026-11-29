import "server-only";
import { NextResponse } from "next/server";
import { getAdminFirestore } from "@/shared/api/firebase-admin";
import { parseFeatureFlags, type FeatureFlagKey, type FeatureFlags } from "./model/feature-flags";

/**
 * Guard de servidor (copiado de Runa Forge, Fase 55): lee `appConfig/featureFlags` con Admin SDK
 * — nunca con el SDK de cliente — para que apagar una bandera oculte la ruta también para quien
 * la llame directo con `curl`, no sólo para quien ve el botón. Responde `404` (no `403`) para que
 * la ruta se vea inexistente. Si el Admin SDK no tiene credenciales, no es este guard quien debe
 * bloquear: el handler ya falla más abajo con su 503.
 *
 * Vive en `entities/feature-flags/server.ts` y no en `shared/api` (donde estaba en Runa Forge)
 * porque depende del contrato de banderas de esta entidad, y `shared` no importa hacia arriba.
 * Los overrides por bodega se suman aquí en la Fase 15.
 */
export async function assertFeatureEnabled(flag: FeatureFlagKey): Promise<NextResponse | null> {
  const flags = await getFeatureFlagsOnServer();
  if (flags?.[flag] ?? true) return null;

  return NextResponse.json({ error: "No encontrado" }, { status: 404 });
}

/** Banderas leídas con Admin SDK. `null` si el servidor no tiene credenciales. */
export async function getFeatureFlagsOnServer(): Promise<FeatureFlags | null> {
  const adminFirestore = getAdminFirestore();
  if (!adminFirestore) return null;
  const snapshot = await adminFirestore.collection("appConfig").doc("featureFlags").get();
  return parseFeatureFlags(snapshot.data());
}
