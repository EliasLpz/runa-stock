import {
  APP_ICON_KEYS,
  type AppIcon,
  type WorkspaceLabels,
  type WorkspaceTheme,
} from "@/entities/workspace";
import type { GeneratedAppIcons } from "@/shared/lib/app-icons";
import { authedFetch } from "@/shared/api/authed-fetch";
import { auth } from "@/shared/api/firebase";
import { deleteWorkspaceImage, uploadWorkspaceImage } from "@/shared/api/storage";
import { generateFlatLogo } from "@/shared/lib/flat-logo";
import { logger } from "@/shared/lib/logger";

/** Sube el logo a `workspaces/{wid}/branding/` (`storage.rules`: admin de la principal). */
export function uploadBrandLogo(workspaceId: string, file: File): Promise<string> {
  return uploadWorkspaceImage(workspaceId, "branding", file);
}

/** El logo anterior se borra después de guardar, nunca antes (best-effort). */
export function deleteBrandLogo(url: string): Promise<void> {
  return deleteWorkspaceImage(url);
}

/**
 * El logo que la bodega tiene guardado, por `/api/workspace/logo` (mismo origen: leerlo directo de
 * Storage desde el navegador pediría CORS en el bucket). `null` si no se pudo.
 */
export async function fetchCurrentLogo(workspaceId: string): Promise<Blob | null> {
  try {
    const user = auth.currentUser;
    if (!user) return null;
    const response = await fetch(
      `/api/workspace/logo?workspaceId=${encodeURIComponent(workspaceId)}`,
      { headers: { Authorization: `Bearer ${await user.getIdToken()}` } },
    );
    return response.ok ? await response.blob() : null;
  } catch {
    return null;
  }
}

/**
 * Aplana el logo (sin transparencia, `generateFlatLogo`) y lo sube junto al original. Avisa y no
 * bloquea: si falla, la marca se guarda igual y los correos llevan el nombre en vez del logo.
 */
export async function uploadFlatLogo(
  workspaceId: string,
  image: Blob | null,
): Promise<string | null> {
  if (!image) return null;
  try {
    return await uploadWorkspaceImage(workspaceId, "branding", await generateFlatLogo(image));
  } catch (error) {
    logger.storageError("uploadFlatLogo", error, { path: `workspaces/${workspaceId}/branding` });
    return null;
  }
}

export function saveBrand(workspaceId: string, theme: WorkspaceTheme, labels: WorkspaceLabels) {
  return authedFetch<{ ok: true }>("/api/workspace/theme", {
    method: "POST",
    body: JSON.stringify({ workspaceId, theme, labels }),
  });
}

/**
 * Sube los cinco PNG de la app instalable (1.2.0) a `workspaces/{wid}/branding/` con nombres
 * planos, así `storage.rules` los cubre sin cambios (admin de la principal, PNG ≤ 2 MB).
 */
export async function uploadAppIcons(
  workspaceId: string,
  generated: GeneratedAppIcons,
): Promise<AppIcon> {
  const urls = await Promise.all(
    APP_ICON_KEYS.map((key) => uploadWorkspaceImage(workspaceId, "branding", generated.files[key])),
  );
  const [icon192, icon512, maskable512, apple180, favicon48] = urls as [
    string,
    string,
    string,
    string,
    string,
  ];
  return {
    icon192,
    icon512,
    maskable512,
    apple180,
    favicon48,
    background: generated.background,
  };
}

/** Los íconos anteriores se borran después de guardar, nunca antes (best-effort). */
export function deleteAppIcons(icon: AppIcon): void {
  for (const key of APP_ICON_KEYS) void deleteWorkspaceImage(icon[key]);
}
