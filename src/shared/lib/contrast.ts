/**
 * Color y contraste (WCAG 2.x) para el theming por bodega (Fase 13, D-13.3). Todo trabaja con
 * hex `#rrggbb`; lo que no se puede leer como tal devuelve `null` y quien llama usa su respaldo.
 */

export const HEX_COLOR = /^#[0-9a-f]{6}$/i;

/** Contraste mínimo AA: 4.5 para texto normal, 3 para texto grande y elementos de interfaz. */
export const AA_TEXT = 4.5;
export const AA_UI = 3;

export type Rgb = { r: number; g: number; b: number };
type Hsl = { h: number; s: number; l: number };

/** `#abc` o `#aabbcc` (con o sin `#`) → `#aabbcc` en minúsculas; cualquier otra cosa → `null`. */
export function normalizeHex(value: string): string | null {
  const raw = value.trim().replace(/^#/, "").toLowerCase();
  const full = /^[0-9a-f]{3}$/.test(raw)
    ? raw
        .split("")
        .map((char) => char + char)
        .join("")
    : raw;
  return /^[0-9a-f]{6}$/.test(full) ? `#${full}` : null;
}

export function hexToRgb(hex: string): Rgb | null {
  const normal = normalizeHex(hex);
  if (!normal) return null;
  const value = Number.parseInt(normal.slice(1), 16);
  return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 };
}

export function rgbToHex({ r, g, b }: Rgb): string {
  const part = (channel: number) =>
    Math.round(Math.min(255, Math.max(0, channel)))
      .toString(16)
      .padStart(2, "0");
  return `#${part(r)}${part(g)}${part(b)}`;
}

/** Luminancia relativa (WCAG): 0 negro, 1 blanco. */
export function relativeLuminance(hex: string): number {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0;
  const linear = (channel: number) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(rgb.r) + 0.7152 * linear(rgb.g) + 0.0722 * linear(rgb.b);
}

/** Razón de contraste entre dos colores, de 1 (igual) a 21 (negro sobre blanco). */
export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/** El texto que se lee mejor encima de `background`: casi blanco o casi negro. */
export function readableOn(background: string, light = "#ffffff", dark = "#09090b"): string {
  return contrastRatio(background, light) >= contrastRatio(background, dark) ? light : dark;
}

function rgbToHsl({ r, g, b }: Rgb): Hsl {
  const [red, green, blue] = [r / 255, g / 255, b / 255];
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const delta = max - min;
  const s = l > 0.5 ? delta / (2 - max - min) : delta / (max + min);
  const h =
    max === red
      ? (green - blue) / delta + (green < blue ? 6 : 0)
      : max === green
        ? (blue - red) / delta + 2
        : (red - green) / delta + 4;
  return { h: h * 60, s, l };
}

function hslToRgb({ h, s, l }: Hsl): Rgb {
  const chroma = (1 - Math.abs(2 * l - 1)) * s;
  const x = chroma * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - chroma / 2;
  const [r, g, b] =
    h < 60
      ? [chroma, x, 0]
      : h < 120
        ? [x, chroma, 0]
        : h < 180
          ? [0, chroma, x]
          : h < 240
            ? [0, x, chroma]
            : h < 300
              ? [x, 0, chroma]
              : [chroma, 0, x];
  return { r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255 };
}

/** El mismo tono y saturación con otra luminosidad (0–1). */
export function withLightness(hex: string, lightness: number): string {
  const rgb = hexToRgb(hex);
  if (!rgb) return hex;
  const hsl = rgbToHsl(rgb);
  return rgbToHex(hslToRgb({ ...hsl, l: Math.min(1, Math.max(0, lightness)) }));
}

export const SCALE_STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;
export type ScaleStep = (typeof SCALE_STEPS)[number];

/** Luminosidad de cada paso de la escala (estilo Tailwind: 50 casi blanco, 950 casi negro). */
const SCALE_LIGHTNESS: Record<ScaleStep, number> = {
  50: 0.97,
  100: 0.93,
  200: 0.86,
  300: 0.76,
  400: 0.64,
  500: 0.52,
  600: 0.44,
  700: 0.36,
  800: 0.29,
  900: 0.22,
  950: 0.13,
};

/** Escala de 11 pasos desde un solo hex (mismo tono y saturación). `null` si el hex no sirve. */
export function colorScale(hex: string): Record<ScaleStep, string> | null {
  if (!hexToRgb(hex)) return null;
  return Object.fromEntries(
    SCALE_STEPS.map((step) => [step, withLightness(hex, SCALE_LIGHTNESS[step])]),
  ) as Record<ScaleStep, string>;
}

/**
 * El tono de `hex` más cercano que alcanza `min` de contraste contra `against`: oscurece sobre un
 * fondo claro y aclara sobre uno oscuro, sin cambiar el tono. Si ya alcanza, lo devuelve igual.
 */
export function ensureContrast(hex: string, against: string, min: number): string {
  const normal = normalizeHex(hex);
  if (!normal) return hex;
  if (contrastRatio(normal, against) >= min) return normal;
  const rgb = hexToRgb(normal);
  if (!rgb) return normal;
  const hsl = rgbToHsl(rgb);
  const darken = relativeLuminance(against) > 0.18;
  for (let step = 1; step <= 100; step += 1) {
    const l = darken ? hsl.l - step / 100 : hsl.l + step / 100;
    if (l < 0 || l > 1) break;
    const candidate = rgbToHex(hslToRgb({ ...hsl, l }));
    if (contrastRatio(candidate, against) >= min) return candidate;
  }
  return darken ? "#000000" : "#ffffff";
}
