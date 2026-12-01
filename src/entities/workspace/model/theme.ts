import { z } from "zod";
import {
  AA_TEXT,
  AA_UI,
  contrastRatio,
  ensureContrast,
  HEX_COLOR,
  readableOn,
  withLightness,
} from "@/shared/lib/contrast";

/**
 * Marca de la bodega (Fase 13, D-13.1): tres colores, el esquema de la tienda y el logo. Vive en
 * `workspaces/{wid}.theme`; lo escribe sólo `POST /api/workspace/theme` (dueño o admin de la
 * principal). Los puntos heredan la marca de su bodega (D-13.4).
 *
 * Los colores no se pintan en ningún componente: se traducen a las variables CSS de los tokens
 * que ya existen (`--primary`, `--primary-text`, `--ring`, `--secondary`, `--accent`, gráficas),
 * así `check-color-literals` sigue vigente (D-13.2).
 */
export const COLOR_SCHEMES = ["system", "light", "dark"] as const;
export type ColorScheme = (typeof COLOR_SCHEMES)[number];

export const COLOR_SCHEME_LABELS: Record<ColorScheme, string> = {
  system: "Como lo tenga el cliente",
  light: "Siempre claro",
  dark: "Siempre oscuro",
};

const hexColor = z
  .string()
  .regex(HEX_COLOR, "Usa un color como #0f766e")
  .transform((value) => value.toLowerCase());

const storageUrl = z.string().url().max(2048);

/**
 * Íconos de la app instalable en el dominio propio (1.2.0): PNG que el navegador genera en Marca a
 * partir de una imagen cuadrada (`shared/lib/app-icons.ts`) y sube a `workspaces/{wid}/branding/`.
 * `background` es el color de relleno del maskable y del de Apple (y el `background_color` del
 * manifiesto). Sin íconos, la app instalada se ve como Runa Stock.
 */
export const appIconSchema = z.object({
  icon192: storageUrl,
  icon512: storageUrl,
  maskable512: storageUrl,
  apple180: storageUrl,
  favicon48: storageUrl,
  background: hexColor,
});
export type AppIcon = z.infer<typeof appIconSchema>;
export const APP_ICON_KEYS = [
  "icon192",
  "icon512",
  "maskable512",
  "apple180",
  "favicon48",
] as const;
export type AppIconKey = (typeof APP_ICON_KEYS)[number];

/** Nombre de la app instalada; más de 12 letras se corta bajo el ícono en Android. */
export const APP_NAME_MAX = 30;

/** Descripción de la vista previa al compartir el enlace (1.2.3); WhatsApp enseña unas dos líneas. */
export const SHARE_DESCRIPTION_MAX = 160;

/**
 * Descripción por omisión al compartir el enlace (1.2.3): general, porque el mismo enlace lleva a
 * la tienda o al acceso del equipo según la bodega lo tenga.
 */
export function defaultShareDescription(name: string): string {
  return `Sitio oficial de ${name}.`;
}

export const workspaceThemeSchema = z.object({
  primary: hexColor.nullable().default(null),
  secondary: hexColor.nullable().default(null),
  accent: hexColor.nullable().default(null),
  /** Esquema de la tienda pública; el panel respeta lo que elija cada persona. */
  colorScheme: z.enum(COLOR_SCHEMES).default("system"),
  logoUrl: storageUrl.nullable().default(null),
  /**
   * El logo sin transparencia (PNG sobre blanco, u oscuro si es claro), para correos y vista previa
   * al compartir (1.2.4): fuera de la app lo transparente puede salir negro. Va junto con `logoUrl`.
   */
  logoFlatUrl: storageUrl.nullable().default(null),
  /** Nombre de la app instalada en el dominio propio (1.2.0); `null` = el de la bodega. */
  appName: z.string().trim().max(APP_NAME_MAX).nullable().default(null),
  // `.catch`: un ícono a medio guardar no tira el resto de la marca al tema de Runa Stock.
  appIcon: appIconSchema.nullable().default(null).catch(null),
  /** Descripción al compartir el enlace (1.2.3); `null` = `defaultShareDescription`. */
  shareDescription: z
    .string()
    .trim()
    .max(SHARE_DESCRIPTION_MAX, `La descripción lleva ${SHARE_DESCRIPTION_MAX} letras o menos`)
    .transform((value) => value || null)
    .nullable()
    .default(null),
});
export type WorkspaceTheme = z.infer<typeof workspaceThemeSchema>;

export const DEFAULT_THEME: WorkspaceTheme = {
  primary: null,
  secondary: null,
  accent: null,
  colorScheme: "system",
  logoUrl: null,
  logoFlatUrl: null,
  appName: null,
  appIcon: null,
  shareDescription: null,
};

/** Tema guardado o el de Runa Stock si no hay o no se puede leer. */
export function parseTheme(value: unknown): WorkspaceTheme {
  const parsed = workspaceThemeSchema.safeParse(value ?? {});
  return parsed.success ? parsed.data : DEFAULT_THEME;
}

// ------------------------------------------------------------------------------ etiquetas

/** Cómo llama la bodega a sus puntos (D-13.4): "sucursal", "tienda"… En `settings.labels`. */
export const workspaceLabelsSchema = z.object({
  branchSingular: z.string().trim().max(30).nullable().default(null),
  branchPlural: z.string().trim().max(30).nullable().default(null),
});
export type WorkspaceLabels = z.infer<typeof workspaceLabelsSchema>;

export function branchLabels(settings: Record<string, unknown> | null | undefined): {
  singular: string;
  plural: string;
} {
  const parsed = workspaceLabelsSchema.safeParse(settings?.labels ?? {});
  const labels = parsed.success ? parsed.data : { branchSingular: null, branchPlural: null };
  return {
    singular: labels.branchSingular || "Punto",
    plural: labels.branchPlural || "Puntos",
  };
}

// ------------------------------------------------------------------------------ tokens

/** Fondos de cada esquema (`globals.css`): contra ellos se mide el contraste. */
export const SCHEME_SURFACES = {
  light: { background: "#fafafa", card: "#ffffff" },
  dark: { background: "#09090b", card: "#121215" },
} as const;

export type ThemeVars = Record<`--${string}`, string>;

function schemeVars(theme: WorkspaceTheme, scheme: "light" | "dark"): ThemeVars {
  const dark = scheme === "dark";
  // El texto de color se mide contra la superficie que menos contraste le da.
  const page = dark ? SCHEME_SURFACES.dark.card : SCHEME_SURFACES.light.background;
  const vars: ThemeVars = {};
  if (theme.primary) {
    const fill = dark ? ensureContrast(theme.primary, page, AA_UI) : theme.primary;
    const foreground = readableOn(fill);
    const textTone = ensureContrast(theme.primary, page, AA_TEXT);
    Object.assign(vars, {
      "--primary": fill,
      "--primary-foreground": foreground,
      "--primary-text": textTone,
      "--ring": fill,
      "--chart-1": textTone,
      "--sidebar-primary": fill,
      "--sidebar-primary-foreground": foreground,
      "--sidebar-ring": fill,
    });
  }
  if (theme.secondary) {
    const surface = withLightness(theme.secondary, dark ? 0.2 : 0.94);
    Object.assign(vars, {
      "--secondary": surface,
      "--secondary-foreground": ensureContrast(
        withLightness(theme.secondary, dark ? 0.92 : 0.2),
        surface,
        AA_TEXT,
      ),
      "--chart-2": ensureContrast(theme.secondary, page, AA_UI),
    });
  }
  if (theme.accent) {
    const surface = withLightness(theme.accent, dark ? 0.16 : 0.94);
    const foreground = ensureContrast(
      withLightness(theme.accent, dark ? 0.92 : 0.2),
      surface,
      AA_TEXT,
    );
    Object.assign(vars, {
      "--accent": surface,
      "--accent-foreground": foreground,
      "--sidebar-accent": surface,
      "--sidebar-accent-foreground": foreground,
      "--chart-3": ensureContrast(theme.accent, page, AA_UI),
    });
  }
  return vars;
}

/** Variables de cada esquema; vacías si la bodega no eligió colores (se queda el de Runa Stock). */
export function themeVars(theme: WorkspaceTheme): { light: ThemeVars; dark: ThemeVars } {
  return { light: schemeVars(theme, "light"), dark: schemeVars(theme, "dark") };
}

function block(selector: string, vars: ThemeVars): string {
  const body = Object.entries(vars)
    .map(([name, value]) => `${name}:${value};`)
    .join("");
  return `${selector}{${body}}`;
}

/**
 * CSS de la marca. En `<html>` (todo el panel, diálogos y avisos que se montan en `body`) con
 * más especificidad que `:root`/`.dark` de `globals.css`, y en `.runa-brand.light|dark` para la
 * tienda, que fuerza su esquema en un contenedor. Sólo lleva hex validados por el esquema.
 */
export function themeCss(theme: WorkspaceTheme): string | null {
  const { light, dark } = themeVars(theme);
  if (Object.keys(light).length === 0) return null;
  return [
    block("html:root:not(.dark)", light),
    block("html.dark", dark),
    block(".runa-brand.light", light),
    block(".runa-brand.dark", dark),
  ].join("");
}

// ------------------------------------------------------------------------------ avisos AA

export type ThemeWarning = { tone: "warning" | "info"; text: string };

/** Lo que conviene saber de la paleta elegida (D-13.3): avisa, nunca bloquea. */
export function themeWarnings(theme: WorkspaceTheme): ThemeWarning[] {
  const warnings: ThemeWarning[] = [];
  const { light, dark } = themeVars(theme);
  if (theme.primary) {
    if (contrastRatio(theme.primary, SCHEME_SURFACES.light.background) < AA_UI) {
      warnings.push({
        tone: "warning",
        text: "El color principal casi no se distingue del fondo claro: los botones pierden presencia.",
      });
    }
    if (contrastRatio(light["--primary"], light["--primary-foreground"]) < AA_TEXT) {
      warnings.push({
        tone: "warning",
        text: "El texto de los botones no alcanza el contraste AA.",
      });
    }
    if (light["--primary-text"] !== theme.primary) {
      warnings.push({
        tone: "info",
        text: `En claro, textos y enlaces usan un tono más oscuro (${light["--primary-text"]}) para leerse bien.`,
      });
    }
    if (dark["--primary"] !== theme.primary) {
      warnings.push({
        tone: "info",
        text: `En oscuro, el color principal se aclara a ${dark["--primary"]} para que se vea.`,
      });
    }
  }
  for (const [key, label] of [
    ["secondary", "secundario"],
    ["accent", "de acento"],
  ] as const) {
    const color = theme[key];
    if (color && contrastRatio(color, SCHEME_SURFACES.light.background) < AA_UI) {
      warnings.push({
        tone: "info",
        text: `El color ${label} se lee poco sobre el fondo claro: en las gráficas se usa un tono ajustado.`,
      });
    }
  }
  return warnings;
}

/**
 * CSS de la marca acotado a un contenedor (`selector`, p. ej. `[data-brand="x"]`), para pintarlo
 * desde el servidor sin tocar `<html>` (hotfix 1.0.1). Next conserva las rutas anteriores ocultas
 * (`<Activity>`) con su DOM, y un `<style>` global que quedara ahí seguía pintando con la marca de
 * otra bodega el login general y el resto de las pantallas.
 */
export function scopedThemeCss(theme: WorkspaceTheme, selector: string): string | null {
  const { light, dark } = themeVars(theme);
  if (Object.keys(light).length === 0) return null;
  return [
    block(`html:not(.dark) ${selector}:not(.dark)`, light),
    block(`html.dark ${selector}:not(.light)`, dark),
    block(`${selector}.light`, light),
    block(`${selector}.dark`, dark),
  ].join("");
}

/** Huella corta y estable de un texto (para nombrar el contenedor de una marca). */
export function brandKey(css: string): string {
  let hash = 5381;
  for (let index = 0; index < css.length; index += 1) {
    hash = ((hash << 5) + hash + css.charCodeAt(index)) | 0;
  }
  return (hash >>> 0).toString(36);
}
