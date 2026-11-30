import "server-only";
import { NextResponse } from "next/server";
import { getAdminFirestore } from "@/shared/api/firebase-admin";
import {
  parseFeatureFlags,
  resolveFeatureFlags,
  type FeatureFlagKey,
  type FeatureFlags,
  type FeatureOverrides,
} from "./model/feature-flags";

/**
 * Guard de servidor (copiado de Runa Forge, Fase 55): lee `appConfig/featureFlags` con Admin SDK
 * — nunca con el SDK de cliente — para que apagar una bandera oculte la ruta también para quien
 * la llame directo con `curl`, no sólo para quien ve el botón. Responde `404` (no `403`) para que
 * la ruta se vea inexistente. Si el Admin SDK no tiene credenciales, no es este guard quien debe
 * bloquear: el handler ya falla más abajo con su 503.
 *
 * Vive en `entities/feature-flags/server.ts` y no en `shared/api` (donde estaba en Runa Forge)
 * porque depende del contrato de banderas de esta entidad, y `shared` no importa hacia arriba.
 * Con `overrides` (los de la bodega que llama, Fase 15) resuelve D-15.4: la bodega sólo puede
 * apagar; el apagado global gana siempre.
 */
export async function assertFeatureEnabled(
  flag: FeatureFlagKey,
  overrides?: FeatureOverrides | null,
): Promise<NextResponse | null> {
  const flags = await getFeatureFlagsOnServer(overrides);
  if (flags?.[flag] ?? true) return null;

  return NextResponse.json({ error: "No encontrado" }, { status: 404 });
}

/** Banderas leídas con Admin SDK, con los overrides de una bodega encima si se pasan. `null` si
 * el servidor no tiene credenciales. */
export async function getFeatureFlagsOnServer(
  overrides?: FeatureOverrides | null,
): Promise<FeatureFlags | null> {
  const adminFirestore = getAdminFirestore();
  if (!adminFirestore) return null;
  const snapshot = await adminFirestore.collection("appConfig").doc("featureFlags").get();
  return resolveFeatureFlags(parseFeatureFlags(snapshot.data()), overrides);
}
