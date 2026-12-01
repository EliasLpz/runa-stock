import "server-only";
import type { Firestore } from "firebase-admin/firestore";
import { z } from "zod";
import {
  nextWorkspaceStatus,
  WORKSPACE_STATUSES,
  type WorkspaceStatus,
  type WorkspaceStatusAction,
} from "./model/schema";
import {
  APP_ICON_KEYS,
  parseTheme,
  workspaceLabelsSchema,
  workspaceThemeSchema,
} from "./model/theme";
import {
  parseFeatureOverrides,
  parseFeaturePilots,
  PILOTABLE_FLAG_KEYS,
  WORKSPACE_FLAG_KEYS,
  type FeatureOverrides,
  type PilotableFlagKey,
  type WorkspaceFlagKey,
} from "@/entities/feature-flags/model/feature-flags";

/**
 * Punto de entrada **sólo de servidor** (FIX-2018): nada de aquí importa el SDK de cliente.
 */
export { nextWorkspaceStatus, WORKSPACE_STATUS_ACTIONS, WORKSPACE_STATUSES } from "./model/schema";
export type { WorkspaceStatus, WorkspaceStatusAction } from "./model/schema";
export { parseTheme } from "./model/theme";
export { workspaceApprovedEmail } from "./lib/approved-email";
export { renameWorkspaceIdentity, resetIdentityChanges } from "./api/identity.server";
export type { IdentityResult } from "./api/identity.server";
export { clearBrandMetaCache, loadBrandMeta } from "./api/brand-meta.server";
export { brandDescription, brandMetadata, type BrandMeta } from "./lib/brand-metadata";
export { isPreviewBot, linkPreviewHtml } from "./lib/link-preview";
export { brandAssetUrl, brandManifest, hasCustomApp, type BrandAsset } from "./lib/brand-manifest";

/** Lo que manda el cambio de nombre y enlace (Ajustes 5). El enlace se valida aparte. */
export const identityInputSchema = z.object({
  name: z.string().trim().min(1, "Ponle nombre a la bodega").max(80, "Máximo 80 caracteres"),
  username: z.string().trim().min(1).max(80),
});
export type { WorkspaceTheme } from "./model/theme";

/** Lo que manda la pantalla de marca (D-13.1, D-13.4). */
export const brandInputSchema = z.object({
  theme: workspaceThemeSchema,
  labels: workspaceLabelsSchema,
});
export type BrandInput = z.infer<typeof brandInputSchema>;

/**
 * El logo tiene que ser un archivo de la propia bodega en Storage
 * (`workspaces/{wid}/branding/…`): la tienda pública no carga imágenes de cualquier sitio.
 */
export function isOwnBrandingUrl(workspaceId: string, url: string): boolean {
  try {
    const parsed = new URL(url);
    const local = ["localhost", "127.0.0.1"].includes(parsed.hostname);
    if (parsed.protocol !== "https:" && !(local && parsed.protocol === "http:")) return false;
    const path = decodeURIComponent(parsed.pathname);
    return path.includes(`/o/workspaces/${workspaceId}/branding/`);
  } catch {
    return false;
  }
}

/**
 * Guarda la marca y cómo se llaman los puntos. `settings.labels` se fusiona sin tocar el resto de
 * `settings`. La tienda la lee directo de la bodega al pintarse (D-13.5): no hay copia que se
 * desfase.
 */
export async function saveWorkspaceBrand(
  db: Firestore,
  input: {
    workspaceId: string;
    brand: BrandInput;
    actorName: string | null;
    /** Con dominio propio activo (`workspaceHasDomain`); sin él, los extras no cambian (1.2.6). */
    customDomain: boolean;
    now?: number;
  },
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const { labels } = input.brand;
  let { theme } = input.brand;
  if (theme.logoUrl && !isOwnBrandingUrl(input.workspaceId, theme.logoUrl)) {
    return { ok: false, status: 400, error: "El logo tiene que subirse desde esta pantalla" };
  }
  if (theme.logoFlatUrl && !isOwnBrandingUrl(input.workspaceId, theme.logoFlatUrl)) {
    return { ok: false, status: 400, error: "El logo tiene que subirse desde esta pantalla" };
  }
  const appIcon = theme.appIcon;
  if (appIcon && APP_ICON_KEYS.some((key) => !isOwnBrandingUrl(input.workspaceId, appIcon[key]))) {
    return { ok: false, status: 400, error: "El ícono tiene que subirse desde esta pantalla" };
  }
  const ref = db.collection("workspaces").doc(input.workspaceId);
  const snapshot = await ref.get();
  if (!snapshot.exists) return { ok: false, status: 404, error: "La bodega no existe" };
  const settings = (snapshot.data()?.settings ?? {}) as Record<string, unknown>;
  if (!input.customDomain) {
    // Sin dominio, la app instalable y la descripción al compartir se quedan como estaban: sólo se
    // puede quitar un ícono que haya quedado de antes.
    const stored = parseTheme(snapshot.data()?.theme);
    theme = {
      ...theme,
      appName: stored.appName,
      shareDescription: stored.shareDescription,
      appIcon: theme.appIcon === null ? null : stored.appIcon,
    };
  }
  await ref.update({
    // La versión plana no vive sin su logo.
    theme: theme.logoUrl ? theme : { ...theme, logoFlatUrl: null },
    settings: { ...settings, labels },
    themeUpdatedAt: input.now ?? Date.now(),
    themeUpdatedByName: input.actorName,
  });
  return { ok: true };
}

/** Firestore admite 500 escrituras por batch; se deja margen. */
const BATCH_LIMIT = 450;

export type WorkspaceStatusChangeResult =
  | { ok: true; status: WorkspaceStatus; membersUpdated: number }
  | { ok: false; reason: "not-found" | "invalid-transition"; current?: WorkspaceStatus };

/**
 * Cambia el estado de una bodega y lo **denormaliza** en `members/{uid}.workspaceStatus` de todos
 * sus miembros (D-1.4), para que las reglas de la Fase 2 decidan con una sola lectura.
 *
 * El documento de la bodega va en el primer batch junto con los primeros miembros. Con más de
 * ~450 miembros hay más de un batch y la propagación deja de ser atómica; para las bodegas de
 * este producto (decenas de personas) no ocurre, y si ocurriera, reintentar la misma acción es
 * idempotente.
 */
export async function changeWorkspaceStatus(
  db: Firestore,
  input: {
    workspaceId: string;
    action: WorkspaceStatusAction;
    actorUid: string;
    reason: string | null;
    now?: number;
  },
): Promise<WorkspaceStatusChangeResult> {
  const workspaceRef = db.collection("workspaces").doc(input.workspaceId);
  const snapshot = await workspaceRef.get();
  if (!snapshot.exists) return { ok: false, reason: "not-found" };

  const rawStatus = snapshot.data()?.status;
  const current = (WORKSPACE_STATUSES as readonly unknown[]).includes(rawStatus)
    ? (rawStatus as WorkspaceStatus)
    : "pending";
  const next = nextWorkspaceStatus(current, input.action);
  if (!next) return { ok: false, reason: "invalid-transition", current };

  const now = input.now ?? Date.now();
  const update: Record<string, unknown> = { status: next, statusChangedAt: now };
  if (input.action === "approve") {
    update.approvedAt = now;
    update.approvedBy = input.actorUid;
  }
  if (input.action === "suspend") {
    update.suspendedAt = now;
    update.suspendedBy = input.actorUid;
    update.suspendedReason = input.reason;
  }
  if (input.action === "reactivate") {
    update.suspendedAt = null;
    update.suspendedBy = null;
    update.suspendedReason = null;
    if (snapshot.data()?.approvedAt == null) {
      update.approvedAt = now;
      update.approvedBy = input.actorUid;
    }
  }

  const members = await workspaceRef.collection("members").get();
  const memberRefs = members.docs.map((member) => member.ref);

  let batch = db.batch();
  batch.update(workspaceRef, update);
  let pending = 1;
  for (const memberRef of memberRefs) {
    if (pending >= BATCH_LIMIT) {
      await batch.commit();
      batch = db.batch();
      pending = 0;
    }
    batch.update(memberRef, { workspaceStatus: next });
    pending += 1;
  }
  await batch.commit();

  return { ok: true, status: next, membersUpdated: memberRefs.length };
}

// ------------------------------------------------------------------------------ banderas

/** Lo que manda el super admin: `true`/`false` fija, `null` vuelve a heredar la global. */
export const featureOverridesInputSchema = z
  .object(
    Object.fromEntries(
      WORKSPACE_FLAG_KEYS.map((key) => [key, z.boolean().nullable().optional()]),
    ) as Record<WorkspaceFlagKey, z.ZodOptional<z.ZodNullable<z.ZodBoolean>>>,
  )
  .strict();
export type FeatureOverridesInput = z.infer<typeof featureOverridesInputSchema>;

/** Entrar (`true`) o salir (`false`) del piloto de una bandera (Fase 18, D-18.1). */
export const featurePilotsInputSchema = z
  .object(
    Object.fromEntries(PILOTABLE_FLAG_KEYS.map((key) => [key, z.boolean().optional()])) as Record<
      PilotableFlagKey,
      z.ZodOptional<z.ZodBoolean>
    >,
  )
  .strict();
export type FeaturePilotsInput = z.infer<typeof featurePilotsInputSchema>;

/**
 * Banderas propias de una bodega (Fase 15, D-15.2: sólo el super admin, por su ruta). Mezcla con
 * lo que ya tenía; `null` borra la llave. Con `pilots` (D-18.1) la mete o la saca del piloto de
 * cada bandera que lo admite. `null` si la bodega no existe.
 */
export async function setWorkspaceFeatureOverrides(
  db: Firestore,
  input: {
    workspaceId: string;
    changes: FeatureOverridesInput;
    pilots?: FeaturePilotsInput;
    actorUid: string;
    now?: number;
  },
): Promise<{ overrides: FeatureOverrides; pilots: PilotableFlagKey[] } | null> {
  const workspaceRef = db.collection("workspaces").doc(input.workspaceId);
  const snapshot = await workspaceRef.get();
  if (!snapshot.exists) return null;
  const data = snapshot.data();
  const next = parseFeatureOverrides(data?.featureOverrides);
  for (const key of WORKSPACE_FLAG_KEYS) {
    const value = input.changes[key];
    if (value === null) delete next[key];
    else if (typeof value === "boolean") next[key] = value;
  }
  const pilots = new Set(parseFeaturePilots(data?.featurePilots));
  for (const key of PILOTABLE_FLAG_KEYS) {
    const value = input.pilots?.[key];
    if (value === true) pilots.add(key);
    else if (value === false) pilots.delete(key);
  }
  const nextPilots = PILOTABLE_FLAG_KEYS.filter((key) => pilots.has(key));
  const now = input.now ?? Date.now();
  await workspaceRef.update({
    featureOverrides: next,
    featurePilots: nextPilots,
    featureOverridesUpdatedAt: now,
    featureOverridesUpdatedBy: input.actorUid,
  });
  return { overrides: next, pilots: nextPilots };
}
