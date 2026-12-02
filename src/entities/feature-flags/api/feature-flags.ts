import { doc, getDoc, setDoc } from "firebase/firestore";
import { authedFetch } from "@/shared/api/authed-fetch";
import { firestore } from "@/shared/api/firebase";
import { queryClient } from "@/shared/api/query-client";
import { parseFeatureFlags, type FeatureFlags } from "../model/feature-flags";

export const FEATURE_FLAGS_QUERY_KEY = ["featureFlags"];

function getFeatureFlagsDocRef() {
  return doc(firestore, "appConfig", "featureFlags");
}

/** Lectura única cacheada: el documento casi nunca cambia y sólo el super admin lo edita. */
export async function getFeatureFlags(): Promise<FeatureFlags> {
  const snapshot = await getDoc(getFeatureFlagsDocRef());
  return parseFeatureFlags(snapshot.data());
}

/** Sólo el super admin (lo exige `firestore.rules`). */
export async function updateFeatureFlags(flags: FeatureFlags): Promise<void> {
  await setDoc(getFeatureFlagsDocRef(), flags, { merge: true });
  void queryClient.invalidateQueries({ queryKey: FEATURE_FLAGS_QUERY_KEY });
  // Guía y landing leen las banderas en caché (Fase 18): que se pongan al día ya. Si falla, se
  // ponen al día solas en un minuto.
  void authedFetch("/api/admin/feature-flags", { method: "POST", body: "{}" }).catch(() => {});
}
