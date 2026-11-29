import "server-only";
import { NextResponse } from "next/server";
import { getAdminFirestore } from "@/shared/api/firebase-admin";
import {
  DEFAULT_FEATURE_FLAGS,
  type FeatureFlagKey,
  type FeatureFlags,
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
 * Los overrides por bodega se suman aquí en la Fase 15.
 */
export async function assertFeatureEnabled(flag: FeatureFlagKey): Promise<NextResponse | null> {
  const adminFirestore = getAdminFirestore();
  if (!adminFirestore) return null;

  const snapshot = await adminFirestore.collection("appConfig").doc("featureFlags").get();
  const flags = { ...DEFAULT_FEATURE_FLAGS, ...snapshot.data() } as FeatureFlags;

  if (flags[flag]) return null;

  return NextResponse.json({ error: "No encontrado" }, { status: 404 });
}
