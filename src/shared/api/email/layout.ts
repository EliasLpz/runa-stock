/**
 * Plantilla base de los correos (fase 2, F2-4). Sin `react-email` (cero dependencias): HTML de
 * tablas con estilos en línea, que es lo único que respetan Gmail, Outlook y Apple Mail, más su
 * versión en texto plano.
 *
 * Los colores van en hexadecimal a propósito: un correo no tiene las variables CSS de la app ni el
 * tema de la bodega. Son los de la marca Runa Stock (teal) sobre fondo claro.
 *
 * Todo lo que viene de datos (nombres de bodega, de personas) pasa por `escapeHtml`.
 *
 * Las plantillas dicen datos concretos (qué, quién, cuándo) en vez de frases de bienvenida. El
 * botón se quedó (Elias, 30-nov-2026: se ve mejor aunque Gmail lo mande a Promociones).
 *
 * Marca (`brand`): el logo de la bodega arriba (por URL pública de Storage, con su token; nunca
 * adjunto) o, sin logo, su nombre en texto; y el botón con su color principal, ajustado para que
 * se lea sobre blanco. Sin marca, la de Runa Stock.
 */
import { AA_TEXT, AA_UI, ensureContrast, HEX_COLOR, readableOn } from "@/shared/lib/contrast";

export type EmailBrand = {
  /** Nombre de la bodega o de su tienda: lo que se lee arriba si no hay logo. */
  name: string;
  /** URL `https` del logo (descarga de Storage con token, legible sin sesión). */
  logoUrl?: string | null;
  /** Color principal (`#rrggbb`). */
  color?: string | null;
};

export type EmailContent = {
  /** Texto corto que los clientes de correo muestran junto al asunto. */
  preheader: string;
  title: string;
  /** Párrafos en texto plano; se escapan. */
  paragraphs: string[];
  /** Lista con viñetas después de los párrafos (las novedades, Fase 25). */
  bullets?: string[];
  /** Imagen grande (la foto de un producto en una campaña, Fase 25). Sólo `https`. */
  image?: { url: string; alt: string };
  /** Tabla de renglones (lo pedido): etiqueta a la izquierda, cifra a la derecha en monoespaciada. */
  rows?: Array<{ label: string; value: string }>;
  /** Renglón de cierre de la tabla, en negritas ("Total"). */
  total?: { label: string; value: string };
  /** Párrafos después de la tabla. */
  after?: string[];
  cta?: { label: string; url: string };
  /** Línea pequeña al pie ("Te llegó porque…"). */
  footnote?: string;
  /** Enlace de baja al pie (campañas, Fase 25, D-25.7). */
  unsubscribe?: { label: string; url: string };
  /** Marca de la bodega; sin ella, la de Runa Stock. */
  brand?: EmailBrand;
};

export type RenderedEmail = { html: string; text: string };

const COLORS = {
  page: "#f4f4f5",
  card: "#ffffff",
  border: "#e4e4e7",
  text: "#18181b",
  muted: "#71717a",
  button: "#0f766e",
} as const;

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Sólo `https:` (o `http:` en local): un enlace con otro esquema no entra a un correo. */
function safeUrl(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.toString() : "#";
  } catch {
    return "#";
  }
}

/** Color del botón: el de la marca, oscurecido si hace falta para verse sobre el blanco. */
function brandButtonColor(color: string | null | undefined): string {
  if (!color || !HEX_COLOR.test(color)) return COLORS.button;
  return ensureContrast(color.toLowerCase(), COLORS.card, AA_UI);
}

/** Logo (o nombre, si no hay logo) arriba de la tarjeta. Sin marca no pinta nada. */
function brandHeader(brand: EmailBrand | undefined, font: string): string {
  if (!brand) return "";
  const logo = brand.logoUrl ? safeUrl(brand.logoUrl) : "#";
  if (logo.startsWith("https://")) {
    return `<img src="${escapeHtml(logo)}" alt="${escapeHtml(brand.name)}" height="48" style="display:block;height:48px;width:auto;max-width:200px;border:0;outline:none;margin:0 0 24px">`;
  }
  if (!brand.name.trim()) return "";
  return `<p style="margin:0 0 24px;${font};font-size:16px;line-height:24px;font-weight:700;color:${brand.color && HEX_COLOR.test(brand.color) ? ensureContrast(brand.color.toLowerCase(), COLORS.card, AA_TEXT) : COLORS.text}">${escapeHtml(brand.name)}</p>`;
}

export function renderEmail(content: EmailContent): RenderedEmail {
  const font = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif";
  const paragraphs = content.paragraphs
    .map(
      (paragraph) =>
        `<p style="margin:0 0 16px;${font};font-size:15px;line-height:24px;color:${COLORS.text}">${escapeHtml(paragraph)}</p>`,
    )
    .join("");
  const bullets =
    content.bullets && content.bullets.length > 0
      ? `<ul style="margin:0 0 16px;padding:0 0 0 20px">${content.bullets
          .map(
            (bullet) =>
              `<li style="margin:0 0 8px;${font};font-size:15px;line-height:24px;color:${COLORS.text}">${escapeHtml(bullet)}</li>`,
          )
          .join("")}</ul>`
      : "";
  const imageUrl = content.image ? safeUrl(content.image.url) : "#";
  const image =
    content.image && imageUrl.startsWith("https://")
      ? `<img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(content.image.alt)}" width="456" style="display:block;width:100%;max-width:456px;height:auto;border:0;outline:none;border-radius:8px;margin:0 0 16px">`
      : "";
  const mono = "font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace";
  const cell = `padding:8px 0;border-bottom:1px solid ${COLORS.border};font-size:14px;line-height:20px;color:${COLORS.text}`;
  const rows =
    content.rows && content.rows.length > 0
      ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px">${content.rows
          .map(
            (row) =>
              `<tr><td style="${cell};${font}">${escapeHtml(row.label)}</td><td align="right" style="${cell};${mono};white-space:nowrap;padding-left:12px">${escapeHtml(row.value)}</td></tr>`,
          )
          .join("")}${
          content.total
            ? `<tr><td style="padding:10px 0 0;${font};font-size:14px;font-weight:600;color:${COLORS.text}">${escapeHtml(content.total.label)}</td><td align="right" style="padding:10px 0 0 12px;${mono};font-size:14px;font-weight:600;color:${COLORS.text};white-space:nowrap">${escapeHtml(content.total.value)}</td></tr>`
            : ""
        }</table>`
      : "";
  const after = (content.after ?? [])
    .map(
      (paragraph) =>
        `<p style="margin:0 0 16px;${font};font-size:15px;line-height:24px;color:${COLORS.text}">${escapeHtml(paragraph)}</p>`,
    )
    .join("");
  const buttonColor = brandButtonColor(content.brand?.color);
  const buttonText = readableOn(buttonColor);
  const cta = content.cta
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 24px"><tr><td style="border-radius:8px;background:${buttonColor}"><a href="${escapeHtml(safeUrl(content.cta.url))}" style="display:inline-block;padding:12px 20px;${font};font-size:15px;font-weight:600;color:${buttonText};text-decoration:none">${escapeHtml(content.cta.label)}</a></td></tr></table>`
    : "";
  const header = brandHeader(content.brand, font);
  const footnote = content.footnote
    ? `<p style="margin:24px 0 0;${font};font-size:12px;line-height:18px;color:${COLORS.muted}">${escapeHtml(content.footnote)}</p>`
    : "";
  const unsubscribe = content.unsubscribe
    ? `<p style="margin:12px 0 0;${font};font-size:12px;line-height:18px;color:${COLORS.muted}"><a href="${escapeHtml(safeUrl(content.unsubscribe.url))}" style="color:${COLORS.muted};text-decoration:underline">${escapeHtml(content.unsubscribe.label)}</a></p>`
    : "";

  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(content.title)}</title></head><body style="margin:0;padding:0;background:${COLORS.page}"><div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(content.preheader)}</div><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLORS.page}"><tr><td align="center" style="padding:32px 16px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:${COLORS.card};border:1px solid ${COLORS.border};border-radius:12px"><tr><td style="padding:32px">${header}<h1 style="margin:0 0 20px;${font};font-size:20px;line-height:28px;color:${COLORS.text}">${escapeHtml(content.title)}</h1>${image}${paragraphs}${bullets}${rows}${after}${cta}${footnote}${unsubscribe}</td></tr></table><p style="margin:16px 0 0;${font};font-size:12px;color:${COLORS.muted}">Runa Stock</p></td></tr></table></body></html>`;

  const text = [
    ...(content.brand?.name ? [content.brand.name, ""] : []),
    content.title,
    "",
    ...content.paragraphs.flatMap((paragraph) => [paragraph, ""]),
    ...(content.bullets && content.bullets.length > 0
      ? [...content.bullets.map((bullet) => `• ${bullet}`), ""]
      : []),
    ...(content.rows && content.rows.length > 0
      ? [
          ...content.rows.map((row) => `${row.label}  ${row.value}`),
          ...(content.total ? [`${content.total.label}  ${content.total.value}`] : []),
          "",
        ]
      : []),
    ...(content.after ?? []).flatMap((paragraph) => [paragraph, ""]),
    ...(content.cta ? [`${content.cta.label}: ${content.cta.url}`, ""] : []),
    ...(content.footnote ? [content.footnote, ""] : []),
    ...(content.unsubscribe
      ? [`${content.unsubscribe.label}: ${content.unsubscribe.url}`, ""]
      : []),
    "Runa Stock",
  ].join("\n");

  return { html, text };
}
