import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { NextResponse } from "next/server";
import { getAdminFirestore } from "@/shared/api/firebase-admin";
import {
  parseFeatureFlags,
  resolveFeatureFlags,
  type FeatureFlagKey,
  type FeatureFlags,
  type WorkspaceFlagSettings,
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
 * Con `settings` (lo que apagó la bodega que llama, Fase 15, y sus pilotos, Fase 18) resuelve
 * D-15.4 y D-18.1: la bodega sólo puede apagar, el apagado global gana siempre y una bandera en
 * "Sólo piloto" vale sólo para las bodegas piloto.
 */
export async function assertFeatureEnabled(
  flag: FeatureFlagKey,
  settings?: WorkspaceFlagSettings | null,
): Promise<NextResponse | null> {
  const flags = await getFeatureFlagsOnServer(settings);
  if (flags?.[flag] ?? true) return null;

  return NextResponse.json({ error: "No encontrado" }, { status: 404 });
}

/** Banderas leídas con Admin SDK, resueltas para una bodega si se pasan sus ajustes. `null` si
 * el servidor no tiene credenciales. Sin bodega, una bandera en piloto se lee apagada. */
export async function getFeatureFlagsOnServer(
  settings?: WorkspaceFlagSettings | null,
): Promise<FeatureFlags | null> {
  const adminFirestore = getAdminFirestore();
  if (!adminFirestore) return null;
  const snapshot = await adminFirestore.collection("appConfig").doc("featureFlags").get();
  return resolveFeatureFlags(parseFeatureFlags(snapshot.data()), settings);
}

/** Etiqueta de la caché de banderas públicas; la invalida `/api/admin/feature-flags`. */
export const PUBLIC_FLAGS_TAG = "feature-flags";

/**
 * Banderas **globales** para lo público y estático (guía y landing, Fase 18 §9.5): no saben de qué
 * bodega es quien las lee, así que una bandera en "Sólo piloto" vale apagada. Va en `"use cache"`
 * para que esas páginas sigan prerenderizadas: se refresca cada minuto y al guardar las banderas
 * en `/admin`. Sin credenciales (p. ej. al compilar sin Admin SDK) o si falla la lectura, todo lo
 * gobernado se lee apagado.
 */
export async function getPublicFeatureFlags(): Promise<{ enableOnlinePayments: boolean }> {
  "use cache";
  cacheLife("minutes");
  cacheTag(PUBLIC_FLAGS_TAG);
  try {
    const flags = await getFeatureFlagsOnServer();
    return { enableOnlinePayments: Boolean(flags?.enableOnlinePayments) };
  } catch {
    return { enableOnlinePayments: false };
  }
}
