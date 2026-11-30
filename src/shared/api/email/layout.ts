/**
 * Plantilla base de los correos (fase 2, F2-4). Sin `react-email` (cero dependencias): HTML de
 * tablas con estilos en línea, que es lo único que respetan Gmail, Outlook y Apple Mail, más su
 * versión en texto plano.
 *
 * Los colores van en hexadecimal a propósito: un correo no tiene las variables CSS de la app ni el
 * tema de la bodega. Son los de la marca Runa Stock (teal) sobre fondo claro.
 *
 * Todo lo que viene de datos (nombres de bodega, de personas) pasa por `escapeHtml`.
 */

export type EmailContent = {
  /** Texto corto que los clientes de correo muestran junto al asunto. */
  preheader: string;
  title: string;
  /** Párrafos en texto plano; se escapan. */
  paragraphs: string[];
  cta?: { label: string; url: string };
  /** Línea pequeña al pie ("Te llegó porque…"). */
  footnote?: string;
};

export type RenderedEmail = { html: string; text: string };

const COLORS = {
  page: "#f4f4f5",
  card: "#ffffff",
  border: "#e4e4e7",
  text: "#18181b",
  muted: "#71717a",
  button: "#0f766e",
  buttonText: "#ffffff",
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

export function renderEmail(content: EmailContent): RenderedEmail {
  const font = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif";
  const paragraphs = content.paragraphs
    .map(
      (paragraph) =>
        `<p style="margin:0 0 16px;${font};font-size:15px;line-height:24px;color:${COLORS.text}">${escapeHtml(paragraph)}</p>`,
    )
    .join("");
  const cta = content.cta
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 24px"><tr><td style="border-radius:8px;background:${COLORS.button}"><a href="${escapeHtml(safeUrl(content.cta.url))}" style="display:inline-block;padding:12px 20px;${font};font-size:15px;font-weight:600;color:${COLORS.buttonText};text-decoration:none">${escapeHtml(content.cta.label)}</a></td></tr></table>`
    : "";
  const footnote = content.footnote
    ? `<p style="margin:24px 0 0;${font};font-size:12px;line-height:18px;color:${COLORS.muted}">${escapeHtml(content.footnote)}</p>`
    : "";

  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(content.title)}</title></head><body style="margin:0;padding:0;background:${COLORS.page}"><div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(content.preheader)}</div><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLORS.page}"><tr><td align="center" style="padding:32px 16px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:${COLORS.card};border:1px solid ${COLORS.border};border-radius:12px"><tr><td style="padding:32px"><h1 style="margin:0 0 20px;${font};font-size:20px;line-height:28px;color:${COLORS.text}">${escapeHtml(content.title)}</h1>${paragraphs}${cta}${footnote}</td></tr></table><p style="margin:16px 0 0;${font};font-size:12px;color:${COLORS.muted}">Runa Stock</p></td></tr></table></body></html>`;

  const text = [
    content.title,
    "",
    ...content.paragraphs.flatMap((paragraph) => [paragraph, ""]),
    ...(content.cta ? [`${content.cta.label}: ${content.cta.url}`, ""] : []),
    ...(content.footnote ? [content.footnote, ""] : []),
    "Runa Stock",
  ].join("\n");

  return { html, text };
}
