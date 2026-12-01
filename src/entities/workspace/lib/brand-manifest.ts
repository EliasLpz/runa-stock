import type { MetadataRoute } from "next";
import { SCHEME_SURFACES, type WorkspaceTheme } from "../model/theme";

/** Íconos de Runa Stock (`public/icons`): los de la app cuando la bodega no sube los suyos. */
export const RUNA_MANIFEST_ICONS: MetadataRoute.Manifest["icons"] = [
  { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
  { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
  { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
];

/** Ruta del mismo origen que sirve un ícono de la bodega (`/api/brand/{wid}/{archivo}`). */
export type BrandAsset =
  "manifest" | "icon-192" | "icon-512" | "maskable-512" | "apple" | "favicon";

export function brandAssetUrl(workspaceId: string, asset: BrandAsset, version: number): string {
  return `/api/brand/${encodeURIComponent(workspaceId)}/${asset}?v=${version}`;
}

/** ¿La bodega personalizó su app instalable? Si no, en su dominio se queda la de Runa Stock. */
export function hasCustomApp(theme: Pick<WorkspaceTheme, "appIcon" | "appName">): boolean {
  return theme.appIcon !== null || Boolean(theme.appName);
}

/**
 * Manifiesto de la app instalable en el dominio propio de una bodega (1.2.0). Igual que el de Runa
 * Stock (`src/app/manifest.ts`: `id`, `start_url: /login`, `standalone`), con su nombre, sus colores
 * y sus íconos. Lo que la bodega no configuró se queda como el de Runa Stock. Los íconos llevan
 * `?v=` con la fecha de la marca para que un ícono nuevo no se quede en caché.
 */
export function brandManifest(input: {
  workspaceId: string;
  name: string;
  theme: WorkspaceTheme;
  version: number;
}): MetadataRoute.Manifest {
  const { workspaceId, theme, version } = input;
  const name = theme.appName?.trim() || input.name;
  const surface =
    theme.colorScheme === "light"
      ? SCHEME_SURFACES.light.background
      : SCHEME_SURFACES.dark.background;
  const icons = theme.appIcon
    ? [
        {
          src: brandAssetUrl(workspaceId, "icon-192", version),
          sizes: "192x192",
          type: "image/png",
          purpose: "any" as const,
        },
        {
          src: brandAssetUrl(workspaceId, "icon-512", version),
          sizes: "512x512",
          type: "image/png",
          purpose: "any" as const,
        },
        {
          src: brandAssetUrl(workspaceId, "maskable-512", version),
          sizes: "512x512",
          type: "image/png",
          purpose: "maskable" as const,
        },
      ]
    : RUNA_MANIFEST_ICONS;
  return {
    id: "/",
    name,
    short_name: name,
    description: `App de ${input.name}.`,
    start_url: "/login",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: theme.appIcon?.background ?? surface,
    theme_color: theme.primary ?? surface,
    lang: "es",
    categories: ["business", "productivity"],
    icons,
  };
}
